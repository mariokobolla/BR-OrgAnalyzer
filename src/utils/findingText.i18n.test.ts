import { describe, expect, it } from 'vitest'
import { TEXTS } from '../i18n/areas/findings.ts'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { germanOnlyFragments, renderAll } from '../i18n/testDictionaries.ts'
import type { DiffFinding, EmployeeNode, FindingKind, PoolFinding } from '../types.ts'
import { LOCATION_LABELS } from './betrvg.ts'
import {
  describeFinding,
  describeObjection,
  describeOccupation,
  describePoolAssignment,
  describePoolMove,
  describeRelease,
  describeSuggestionAccepted,
  formatGrade,
  formatLocation,
  formerPositionLabel,
  managerLabel,
  nodeLabel,
  nodeLabelWithNumber,
  personLabel,
  positionName,
  shortGrade,
  type FindingText,
  type NodeIndex,
} from './findingText.ts'
import { TRANSFER_CONSENT_LABELS } from './pool.ts'

/**
 * Prüfpunkt- und Rückmeldetexte in Deutsch, Englisch und Französisch. Die Beispieldaten sind neutral („Alpha“, „Role A“), damit
 * in der englischen und französischen Fassung kein deutscher Text aus den Daten stammt.
 */

const node = (id: string, fields: Partial<EmployeeNode> = {}): EmployeeNode => ({
  id,
  name: 'Alpha',
  title: 'Role A',
  grade: 9,
  location: 'FRA',
  department: 'Dept A',
  isInternal: true,
  isBrRelevant: true,
  managerId: null,
  children: [],
  ...fields,
})

const OLD_NODES: EmployeeNode[] = [
  node('P001', { title: 'Head', grade: 14 }),
  node('P002', { name: 'Beta', title: 'Role B', managerId: 'P001' }),
  node('P003', { name: '', title: 'Role V', managerId: 'P001' }),
  node('P004', { name: '', title: '', managerId: 'P001' }),
  node('P005', { name: 'Gamma', title: 'Role C', personnelNumber: 'b1', managerId: 'P001' }),
  node('P006', { name: 'Delta', title: 'Consultant', isInternal: false, grade: null, managerId: 'P001' }),
  node('P007', {
    name: 'Eva / Finn',
    title: 'Role S',
    managerId: 'P001',
    occupants: [
      { name: 'Eva', personnelNumber: 'b2', fte: 0.6, isInternal: true },
      { name: 'Finn', personnelNumber: 'b3', fte: 0.4, isInternal: true },
    ],
  }),
]
const NEW_NODES: EmployeeNode[] = OLD_NODES.map((entry) => {
  if (entry.id === 'P003') return { ...entry, name: 'Hana' }
  if (entry.id === 'P007') {
    return { ...entry, name: 'Finn', occupants: [{ name: 'Finn', personnelNumber: 'b3', fte: 0.4, isInternal: true }] }
  }
  return entry
})
const OLD: NodeIndex = new Map(OLD_NODES.map((entry) => [entry.id, entry]))
const NEW: NodeIndex = new Map(NEW_NODES.map((entry) => [entry.id, entry]))

const base = (nodeId: string) => ({ nodeId, brRelevant: true })
const pool = (fields: Partial<PoolFinding> = {}): PoolFinding => ({
  ...base('P005'),
  kind: 'VERBLEIB_POOL',
  poolIndex: 0,
  personName: 'Gamma',
  personnelNumber: 'b1',
  oldTitle: 'Role C',
  oldGrade: 9,
  oldLocation: 'FRA',
  oldDepartment: '',
  isInternal: true,
  ...fields,
})

/** Jede Art von Prüfpunkt mit ihren Varianten; die Schlüssel stehen in den Erwartungen unten. */
const CASES = {
  transferPosition: {
    ...base('P003'),
    kind: 'VERSETZUNG_99',
    reasons: ['STELLEN_WECHSEL'],
    fromNodeId: 'P002',
    oldManagerId: 'P001',
    newManagerId: 'P001',
    oldDepartment: 'Dept A',
    newDepartment: 'Dept A',
    oldLocation: 'FRA',
    newLocation: 'FRA',
  },
  transferUnknownSource: {
    ...base('PXX'),
    kind: 'VERSETZUNG_99',
    reasons: ['STELLEN_WECHSEL'],
    oldManagerId: null,
    newManagerId: null,
    oldDepartment: '',
    newDepartment: '',
    oldLocation: '',
    newLocation: '',
  },
  transferManager: {
    ...base('P005'),
    kind: 'VERSETZUNG_99',
    reasons: ['MANAGER_WECHSEL'],
    oldManagerId: null,
    newManagerId: 'P002',
    oldDepartment: '',
    newDepartment: '',
    oldLocation: 'FRA',
    newLocation: 'FRA',
  },
  transferDepartmentLocation: {
    ...base('P005'),
    kind: 'VERSETZUNG_99',
    reasons: ['ABTEILUNGS_WECHSEL', 'STANDORT_WECHSEL'],
    oldManagerId: 'P001',
    newManagerId: 'P001',
    oldDepartment: 'Dept A',
    newDepartment: 'Dept B',
    oldLocation: 'FRA',
    newLocation: 'HAM',
  },
  transferAll: {
    ...base('P005'),
    kind: 'VERSETZUNG_99',
    reasons: ['MANAGER_WECHSEL', 'ABTEILUNGS_WECHSEL', 'STANDORT_WECHSEL'],
    personName: 'Eva',
    oldManagerId: 'P001',
    newManagerId: null,
    oldDepartment: 'Dept A',
    newDepartment: '',
    oldLocation: 'FRA',
    newLocation: '',
  },
  regradeHigher: { ...base('P005'), kind: 'HOEHERGRUPPIERUNG', oldGrade: 9, newGrade: 11 },
  regradeLower: { ...base('P005'), kind: 'RUECKGRUPPIERUNG', oldGrade: 11, newGrade: null },
  regradeUndirected: { ...base('P005'), kind: 'EINGRUPPIERUNG', oldGrade: null, newGrade: 9, personName: 'Eva' },
  vacancyNew: { ...base('P003'), kind: 'NEUE_STELLE_93', origin: 'NEU', previousPersonName: '' },
  partVacancy: { ...base('P007'), kind: 'NEUE_STELLE_93', origin: 'TEILVAKANZ', previousPersonName: 'Eva', openFte: 0.6 },
  partVacancyNoName: {
    ...base('PXX'),
    kind: 'NEUE_STELLE_93',
    origin: 'TEILVAKANZ',
    previousPersonName: '',
    openFte: 0.25,
  },
  freedMoved: {
    ...base('P005'),
    kind: 'NEUE_STELLE_93',
    origin: 'FREI_GEWORDEN',
    previousPersonName: 'Gamma',
    movedToNodeId: 'P003',
  },
  freedPool: {
    ...base('P005'),
    kind: 'NEUE_STELLE_93',
    origin: 'FREI_GEWORDEN',
    previousPersonName: 'Gamma',
    personInPool: true,
  },
  freedEnds: { ...base('P005'), kind: 'NEUE_STELLE_93', origin: 'FREI_GEWORDEN', previousPersonName: 'Gamma' },
  vacancyChanged: { ...base('P004'), kind: 'NEUE_STELLE_93', origin: 'GEAENDERT', previousPersonName: '' },
  span: { ...base('P001'), kind: 'FUEHRUNGSSPANNE', directReports: 9, previousDirectReports: 5 },
  spanNew: { ...base('P001'), kind: 'FUEHRUNGSSPANNE', directReports: 9, previousDirectReports: null },
  arrivalNew: { ...base('P003'), kind: 'ZUGANG_99', isNewPosition: true, personName: 'Hana', previousPersonName: '' },
  arrivalReplaced: {
    ...base('P005'),
    kind: 'ZUGANG_99',
    isNewPosition: false,
    personName: 'Hana',
    previousPersonName: 'Gamma',
  },
  arrivalVacant: { ...base('P003'), kind: 'ZUGANG_99', isNewPosition: false, personName: 'Hana', previousPersonName: '' },
  arrivalShared: {
    ...base('P007'),
    kind: 'ZUGANG_99',
    isNewPosition: false,
    personName: 'Hana',
    personIsInternal: true,
    previousPersonName: '',
    sharedWith: 'Eva',
  },
  arrivalExternal: { ...base('P006'), kind: 'ZUGANG_99', isNewPosition: true, personName: 'Delta', previousPersonName: '' },
  arrivalNoGrade: {
    ...base('P006'),
    kind: 'ZUGANG_99',
    isNewPosition: false,
    personName: 'Hana',
    personIsInternal: true,
    previousPersonName: 'Delta',
  },
  externalNew: { ...base('P006'), kind: 'FREMDPERSONAL_92', origin: 'NEU', personName: 'Delta', previousPersonName: '' },
  externalVacant: {
    ...base('P006'),
    kind: 'FREMDPERSONAL_92',
    origin: 'VAKANZ_BESETZT',
    personName: 'Delta',
    previousPersonName: '',
  },
  externalOwn: {
    ...base('P006'),
    kind: 'FREMDPERSONAL_92',
    origin: 'EIGENPERSONAL_ERSETZT',
    personName: 'Delta',
    previousPersonName: 'Gamma',
  },
  externalReplaced: {
    ...base('P006'),
    kind: 'FREMDPERSONAL_92',
    origin: 'EXTERNE_ERSETZT',
    personName: 'Delta',
    previousPersonName: 'Echo',
  },
  externalStatus: {
    ...base('P005'),
    kind: 'FREMDPERSONAL_92',
    origin: 'STATUSWECHSEL',
    personName: 'Gamma',
    previousPersonName: '',
  },
  departureMoved: {
    ...base('P005'),
    kind: 'WEGFALL',
    positionRemoved: true,
    personName: 'Gamma',
    movedToNodeId: 'P003',
  },
  departurePoolRemoved: {
    ...base('P005'),
    kind: 'WEGFALL',
    positionRemoved: true,
    personName: 'Gamma',
    personInPool: true,
  },
  departurePoolAssignment: {
    ...base('P005'),
    kind: 'WEGFALL',
    positionRemoved: false,
    personName: 'Gamma',
    personInPool: true,
  },
  departureRemovedInquiry: { ...base('P005'), kind: 'WEGFALL', positionRemoved: true, personName: 'Gamma' },
  departureAssignmentInquiry: { ...base('P005'), kind: 'WEGFALL', positionRemoved: false, personName: 'Gamma' },
  departureExternal: { ...base('P006'), kind: 'WEGFALL', positionRemoved: true, personName: 'Delta' },
  departureVacant: { ...base('P003'), kind: 'WEGFALL', positionRemoved: true, personName: '' },
  changeTitle: {
    ...base('P005'),
    kind: 'STELLENAENDERUNG',
    oldTitle: 'Role C',
    newTitle: 'Role D',
    oldIsInternal: true,
    newIsInternal: true,
  },
  changeStatus: {
    ...base('P005'),
    kind: 'STELLENAENDERUNG',
    oldTitle: 'Role C',
    newTitle: 'Role C',
    oldIsInternal: true,
    newIsInternal: false,
  },
  changeWorkingTime: {
    ...base('P007'),
    kind: 'STELLENAENDERUNG',
    oldTitle: 'Role S',
    newTitle: 'Role S',
    oldIsInternal: true,
    newIsInternal: true,
    oldFte: 0.6,
    newFte: 0.5,
    personName: 'Eva',
  },
  changeAll: {
    ...base('P005'),
    kind: 'STELLENAENDERUNG',
    oldTitle: '',
    newTitle: 'Role D',
    oldIsInternal: false,
    newIsInternal: true,
    oldFte: 1,
    newFte: 0.8,
  },
  pool1: pool(),
  pool1Note: pool({
    ...base(''),
    personnelNumber: '',
    oldTitle: '',
    oldGrade: null,
    oldLocation: '',
    note: 'Note from the TOM planning.',
  }),
  pool2: pool({ transfer: true, transferConsent: 'no_objection', suggestedTargetId: 'P003' }),
  pool2Open: pool({ transfer: true, transferConsent: 'pending' }),
  poolObjected: pool({ objected613a: true }),
  poolExternal: pool({
    ...base('P006'),
    personName: 'Delta',
    personnelNumber: '',
    oldTitle: 'Consultant',
    oldGrade: null,
    oldLocation: 'EXT',
    isInternal: false,
  }),
} satisfies Record<string, DiffFinding>

type CaseName = keyof typeof CASES
const caseNames = Object.keys(CASES) as CaseName[]
const FIELDS = ['measure', 'badge', 'reason', 'before', 'after', 'assessment'] as const satisfies readonly (keyof FindingText)[]

const describeCase = (name: CaseName, locale?: Locale): FindingText => describeFinding(CASES[name], OLD, NEW, locale)

/** In den Erwartungen steht „~“ für ein geschütztes Leerzeichen (französische Typografie). */
const nb = (text: string) => text.replaceAll('~', '\u00A0')

type Row = readonly [name: CaseName, measure: string, badge: string, reason: string, before: string, after: string]

const EXPECTED: Readonly<Record<'en' | 'fr', readonly Row[]>> = {
  en: [
    ['transferPosition', 'Transfer', '§ 99 Transfer: Position change from P002', 'Change to another position (formerly P002)', 'Position: P002 Beta (Role B)', 'Position: P003 Hana (Role V)'],
    ['transferUnknownSource', 'Transfer', '§ 99 Transfer: Position change from another position', 'Change to another position (formerly unknown)', 'Position: unknown', 'Position: PXX'],
    ['transferManager', 'Transfer', '§ 99 Transfer: new line manager P002', 'Change of disciplinary line manager', 'Line manager: none (top level)', 'Line manager: P002 Beta (Role B)'],
    ['transferDepartmentLocation', 'Transfer', '§ 99 Transfer: Department Dept B · Location HAM', 'Change of department/unit (Dept A → Dept B) + Change of location (FRA → HAM)', 'Department: Dept A; Location: Frankfurt am Main (FRA)', 'Department: Dept B; Location: Hamburg (HAM)'],
    ['transferAll', 'Transfer', 'Eva: § 99 Transfer: no line manager in future · Department not specified · Location not specified', 'Eva: Change of disciplinary line manager + Change of department/unit (Dept A → not specified) + Change of location (FRA → not specified)', 'Line manager: P001 Alpha (Head); Department: Dept A; Location: Frankfurt am Main (FRA)', 'Line manager: none (top level); Department: not specified; Location: not specified'],
    ['regradeHigher', 'Higher grading', 'Higher grading: G9 → G11', 'Grade 9 → Grade 11', 'Grade 9', 'Grade 11'],
    ['regradeLower', 'Lower grading', 'Lower grading: G11 → none', 'Grade 11 → no grading', 'Grade 11', 'no grading'],
    ['regradeUndirected', 'Grading / regrading', 'Eva: Grading changed: none → G9', 'Eva: no grading → Grade 9', 'no grading', 'Grade 9'],
    ['vacancyNew', 'New position (unfilled)', 'New position – check posting § 93', 'Newly created position without an occupant', 'does not exist', 'vacant'],
    ['partVacancy', 'Part-vacancy (free share of the position)', 'Part-vacancy 60% (0.6 FTE) – check posting § 93 / increase in hours § 9 TzBfG', 'Free share of 60% (0.6 FTE) in the position that remains filled (freed by the departure of Eva)', 'Eva / Finn: 100% of 100% filled', 'Finn: 40% of 100% filled, 60% open'],
    ['partVacancyNoName', 'Part-vacancy (free share of the position)', 'Part-vacancy 25% (0.25 FTE) – check posting § 93 / increase in hours § 9 TzBfG', 'Free share of 25% (0.25 FTE) in the position that remains filled', 'does not exist', 'partly filled'],
    ['freedMoved', 'Position becomes vacant', 'Becomes vacant – check posting § 93', 'Previous occupant (Gamma) moves to P003', 'filled by Gamma', 'vacant'],
    ['freedPool', 'Position becomes vacant', 'Becomes vacant – check posting § 93', 'Previous occupant (Gamma) moves to the employee pool', 'filled by Gamma', 'vacant'],
    ['freedEnds', 'Position becomes vacant', 'Becomes vacant – check posting § 93', 'Previous assignment (Gamma) ends', 'filled by Gamma', 'vacant'],
    ['vacancyChanged', 'Vacant position changed', 'Vacancy changed – check posting § 93', 'Unfilled position with changed allocation or attributes', 'vacant', 'vacant (changed)'],
    ['span', 'Critical span of control', 'Span of control: 9 direct reports', 'More than 8 direct reports', '5 direct reports', '9 direct reports'],
    ['spanNew', 'Critical span of control', 'Span of control: 9 direct reports', 'More than 8 direct reports', 'Position does not exist', '9 direct reports'],
    ['arrivalNew', 'New hire / arrival', '§ 99 Hiring/grading: new position filled', 'New position with an occupant', 'does not exist', 'filled by Hana (Grade 9)'],
    ['arrivalReplaced', 'New hire / arrival', '§ 99 Hiring/grading: newly filled', 'Position newly filled (formerly Gamma)', 'filled by Gamma', 'filled by Hana (Grade 9)'],
    ['arrivalVacant', 'New hire / arrival', '§ 99 Hiring/grading: newly filled', 'Previously vacant position is being filled', 'vacant', 'filled by Hana (Grade 9)'],
    ['arrivalShared', 'New hire / arrival', '§ 99 Hiring/grading: additionally filled', 'Person joins the partly filled position (still there: Eva)', 'filled by Eva', 'filled by Hana (Grade 9), still there: Eva'],
    ['arrivalExternal', 'New hire / arrival', '§ 99 Hiring: new position filled', 'New position with an occupant', 'does not exist', 'filled by Delta'],
    ['arrivalNoGrade', 'New hire / arrival', '§ 99 Hiring/grading: newly filled', 'Position newly filled (formerly Delta)', 'filled by Delta', 'filled by Hana (no grading)'],
    ['externalNew', 'External staff', 'External staff – check § 92 / § 80 para. 2', 'New position with an external occupant', 'does not exist', 'filled externally by Delta'],
    ['externalVacant', 'External staff', 'External staff – check § 92 / § 80 para. 2', 'Previously vacant position is filled externally', 'vacant', 'filled externally by Delta'],
    ['externalOwn', 'External staff', 'External staff – check § 92 / § 80 para. 2', 'In-house staff (Gamma) replaced by an external occupant', 'filled internally by Gamma', 'filled externally by Delta'],
    ['externalReplaced', 'External staff', 'External staff – check § 92 / § 80 para. 2', 'Change of external occupant (formerly Echo)', 'filled externally by Echo', 'filled externally by Delta'],
    ['externalStatus', 'External staff', 'Recorded as external – check § 92 / § 80 para. 2', 'Previously internal person is recorded as external in the target state', 'recorded as internal', 'recorded as external'],
    ['departureMoved', 'Position removed', 'Removed in target state – person moves to P003', 'Position no longer exists in the target state; previous occupant moves to P003', 'filled by Gamma', 'no longer exists (person in P003)'],
    ['departurePoolRemoved', 'Position removed', 'Removed in target state – person in pool', 'Position no longer exists in the target state; previous occupant is in the employee pool', 'filled by Gamma', 'no longer exists'],
    ['departurePoolAssignment', 'Assignment ends', 'Previous assignment in pool: Gamma', 'Previous occupant no longer in the position in the target state but in the employee pool', 'filled by Gamma', 'no longer in this position'],
    ['departureRemovedInquiry', 'Position removed', 'Removed in target state – retention enquiry', 'Position no longer exists in the target state', 'filled by Gamma', 'no longer exists'],
    ['departureAssignmentInquiry', 'Assignment ends', 'Previous assignment ends: Gamma – retention enquiry', 'Previous occupant no longer in the position in the target state', 'filled by Gamma', 'no longer in this position'],
    ['departureExternal', 'Position removed', 'Removed in target state', 'Position no longer exists in the target state', 'filled by Delta', 'no longer exists'],
    ['departureVacant', 'Position removed', 'Removed in target state', 'Position no longer exists in the target state', 'vacant', 'no longer exists'],
    ['changeTitle', 'Position changed', 'Role changed', 'Position title changed', 'Role: Role C', 'Role: Role D'],
    ['changeStatus', 'Position changed', 'Status: internal → external', 'Internal/external status changed', 'Status: internal', 'Status: external'],
    ['changeWorkingTime', 'Working-time share changed', 'Eva: Working time: 60% → 50%', 'Eva: Working-time share changed', 'Working time: 60% (0.6 FTE)', 'Working time: 50% (0.5 FTE)'],
    ['changeAll', 'Position changed', 'Role changed · Status: external → internal · Working time: 100% → 80%', 'Position title changed + Internal/external status changed + Working-time share changed', 'Role: untitled; Status: external; Working time: 100% (1.0 FTE)', 'Role: Role D; Status: internal; Working time: 80% (0.8 FTE)'],
    ['pool1', 'Employee pool', 'In pool – retention unresolved', 'Person without a position / retention unresolved', 'formerly P005 Role C, Grade 9, FRA', 'without a position, retention unresolved'],
    ['pool1Note', 'Employee pool', 'In pool – retention unresolved', 'Person without a position / retention unresolved', 'formerly untitled, no grading, no location', 'without a position, retention unresolved'],
    ['pool2', 'Employee pool', 'In pool – transfer planned (§ 613a BGB)', 'Person without a position, transfer planned as part of the transfer of undertaking', 'formerly P005 Role C, Grade 9, FRA', 'without a position, transfer planned (No objection (period expired), Target position P003)'],
    ['pool2Open', 'Employee pool', 'In pool – transfer planned (§ 613a BGB)', 'Person without a position, transfer planned as part of the transfer of undertaking', 'formerly P005 Role C, Grade 9, FRA', 'without a position, transfer planned'],
    ['poolObjected', 'Employee pool', 'In pool – objection § 613a para. 6', 'Person without a position / retention unresolved (objection to the transfer, § 613a para. 6 BGB)', 'formerly P005 Role C, Grade 9, FRA', 'without a position, retention unresolved (objection § 613a para. 6 BGB)'],
    ['poolExternal', 'Employee pool', 'In pool – retention unresolved', 'Person without a position / retention unresolved', 'formerly P006 Consultant, no grading, EXT', 'without a position, retention unresolved'],
  ],
  fr: (
    [
      ['transferPosition', 'Mutation', '§ 99 Mutation~: Changement de poste depuis P002', 'Passage à un autre poste (précédemment P002)', 'Poste~: P002 Beta (Role B)', 'Poste~: P003 Hana (Role V)'],
      ['transferUnknownSource', 'Mutation', '§ 99 Mutation~: Changement de poste depuis un autre poste', 'Passage à un autre poste (précédemment inconnu)', 'Poste~: inconnu', 'Poste~: PXX'],
      ['transferManager', 'Mutation', '§ 99 Mutation~: nouveau supérieur hiérarchique P002', 'Changement de supérieur hiérarchique (disciplinaire)', 'Supérieur hiérarchique~: aucun (niveau supérieur)', 'Supérieur hiérarchique~: P002 Beta (Role B)'],
      ['transferDepartmentLocation', 'Mutation', '§ 99 Mutation~: Département Dept B · Site HAM', 'Changement de département/d’unité (Dept A → Dept B) + Changement de site (FRA → HAM)', 'Département~: Dept A~; Site~: Francfort-sur-le-Main (FRA)', 'Département~: Dept B~; Site~: Hambourg (HAM)'],
      ['transferAll', 'Mutation', 'Eva~: § 99 Mutation~: désormais sans supérieur hiérarchique · Département non renseigné · Site non renseigné', 'Eva~: Changement de supérieur hiérarchique (disciplinaire) + Changement de département/d’unité (Dept A → non renseigné) + Changement de site (FRA → non renseigné)', 'Supérieur hiérarchique~: P001 Alpha (Head)~; Département~: Dept A~; Site~: Francfort-sur-le-Main (FRA)', 'Supérieur hiérarchique~: aucun (niveau supérieur)~; Département~: non renseigné~; Site~: non renseigné'],
      ['regradeHigher', 'Reclassement à la hausse', 'Reclassement à la hausse~: G9 → G11', 'Grade 9 → Grade 11', 'Grade 9', 'Grade 11'],
      ['regradeLower', 'Reclassement à la baisse', 'Reclassement à la baisse~: G11 → sans', 'Grade 11 → sans classement', 'Grade 11', 'sans classement'],
      ['regradeUndirected', 'Classement / reclassement', 'Eva~: Classement modifié~: sans → G9', 'Eva~: sans classement → Grade 9', 'sans classement', 'Grade 9'],
      ['vacancyNew', 'Nouveau poste (non pourvu)', 'Nouveau poste – vérifier la publication § 93', 'Poste nouvellement créé sans titulaire', 'inexistant', 'vacant'],
      ['partVacancy', 'Vacance partielle (quote-part libre)', 'Vacance partielle 60~% (0,6~ETP) – vérifier la publication § 93 / augmentation du temps de travail § 9 TzBfG', 'Quote-part libre de 60~% (0,6~ETP) sur le poste qui reste occupé (libérée par le départ du titulaire précédent~: Eva)', 'Eva / Finn~: 100~% occupés sur 100~%', 'Finn~: 40~% occupés sur 100~%, 60~% libres'],
      ['partVacancyNoName', 'Vacance partielle (quote-part libre)', 'Vacance partielle 25~% (0,25~ETP) – vérifier la publication § 93 / augmentation du temps de travail § 9 TzBfG', 'Quote-part libre de 25~% (0,25~ETP) sur le poste qui reste occupé', 'inexistant', 'partiellement occupé'],
      ['freedMoved', 'Poste libéré', 'Devient vacant – vérifier la publication § 93', 'Le titulaire précédent (Gamma) passe sur P003', 'occupé par Gamma', 'vacant'],
      ['freedPool', 'Poste libéré', 'Devient vacant – vérifier la publication § 93', 'Le titulaire précédent (Gamma) passe dans le pool de collaborateurs', 'occupé par Gamma', 'vacant'],
      ['freedEnds', 'Poste libéré', 'Devient vacant – vérifier la publication § 93', 'L’affectation précédente (Gamma) est supprimée', 'occupé par Gamma', 'vacant'],
      ['vacancyChanged', 'Poste vacant modifié', 'Vacance modifiée – vérifier la publication § 93', 'Poste non pourvu avec un rattachement ou des caractéristiques modifiés', 'vacant', 'vacant (modifié)'],
      ['span', 'Périmètre d’encadrement critique', 'Périmètre d’encadrement~: 9 subordonnés directs', 'Plus de 8 subordonnés directs', '5 subordonnés directs', '9 subordonnés directs'],
      ['spanNew', 'Périmètre d’encadrement critique', 'Périmètre d’encadrement~: 9 subordonnés directs', 'Plus de 8 subordonnés directs', 'Poste inexistant', '9 subordonnés directs'],
      ['arrivalNew', 'Embauche / arrivée', '§ 99 Embauche/classement~: nouveau poste pourvu', 'Nouveau poste avec titulaire', 'inexistant', 'occupé par Hana (Grade 9)'],
      ['arrivalReplaced', 'Embauche / arrivée', '§ 99 Embauche/classement~: nouvellement pourvu', 'Poste nouvellement pourvu (précédemment Gamma)', 'occupé par Gamma', 'occupé par Hana (Grade 9)'],
      ['arrivalVacant', 'Embauche / arrivée', '§ 99 Embauche/classement~: nouvellement pourvu', 'Poste jusqu’ici vacant, désormais pourvu', 'vacant', 'occupé par Hana (Grade 9)'],
      ['arrivalShared', 'Embauche / arrivée', '§ 99 Embauche/classement~: pourvu en complément', 'La personne rejoint le poste partiellement occupé (toujours en poste~: Eva)', 'occupé par Eva', 'occupé par Hana (Grade 9), toujours en poste~: Eva'],
      ['arrivalExternal', 'Embauche / arrivée', '§ 99 Embauche~: nouveau poste pourvu', 'Nouveau poste avec titulaire', 'inexistant', 'occupé par Delta'],
      ['arrivalNoGrade', 'Embauche / arrivée', '§ 99 Embauche/classement~: nouvellement pourvu', 'Poste nouvellement pourvu (précédemment Delta)', 'occupé par Delta', 'occupé par Hana (sans classement)'],
      ['externalNew', 'Personnel externe', 'Personnel externe – vérifier § 92 / § 80 al. 2', 'Nouveau poste avec une personne externe', 'inexistant', 'occupé par Delta (externe)'],
      ['externalVacant', 'Personnel externe', 'Personnel externe – vérifier § 92 / § 80 al. 2', 'Poste jusqu’ici vacant, pourvu par une personne externe', 'vacant', 'occupé par Delta (externe)'],
      ['externalOwn', 'Personnel externe', 'Personnel externe – vérifier § 92 / § 80 al. 2', 'Le personnel interne (Gamma) est remplacé par une personne externe', 'occupé par Gamma (interne)', 'occupé par Delta (externe)'],
      ['externalReplaced', 'Personnel externe', 'Personnel externe – vérifier § 92 / § 80 al. 2', 'Changement de la personne externe (précédemment Echo)', 'occupé par Echo (externe)', 'occupé par Delta (externe)'],
      ['externalStatus', 'Personnel externe', 'Passage en externe – vérifier § 92 / § 80 al. 2', 'Personne jusqu’ici interne, enregistrée comme externe dans la situation cible', 'enregistrée comme interne', 'enregistrée comme externe'],
      ['departureMoved', 'Poste supprimé', 'Supprimé dans la situation cible – la personne passe sur P003', 'Poste inexistant dans la situation cible~; le titulaire précédent passe sur P003', 'occupé par Gamma', 'n’existe plus (personne sur P003)'],
      ['departurePoolRemoved', 'Poste supprimé', 'Supprimé dans la situation cible – personne dans le pool', 'Poste inexistant dans la situation cible~; le titulaire précédent figure dans le pool de collaborateurs', 'occupé par Gamma', 'n’existe plus'],
      ['departurePoolAssignment', 'Affectation supprimée', 'Affectation précédente dans le pool~: Gamma', 'Le titulaire précédent n’occupe plus le poste dans la situation cible mais figure dans le pool de collaborateurs', 'occupé par Gamma', 'plus sur ce poste'],
      ['departureRemovedInquiry', 'Poste supprimé', 'Supprimé dans la situation cible – demande de maintien', 'Poste inexistant dans la situation cible', 'occupé par Gamma', 'n’existe plus'],
      ['departureAssignmentInquiry', 'Affectation supprimée', 'Affectation précédente supprimée~: Gamma – demande de maintien', 'Le titulaire précédent n’occupe plus le poste dans la situation cible', 'occupé par Gamma', 'plus sur ce poste'],
      ['departureExternal', 'Poste supprimé', 'Supprimé dans la situation cible', 'Poste inexistant dans la situation cible', 'occupé par Delta', 'n’existe plus'],
      ['departureVacant', 'Poste supprimé', 'Supprimé dans la situation cible', 'Poste inexistant dans la situation cible', 'vacant', 'n’existe plus'],
      ['changeTitle', 'Poste modifié', 'Fonction modifiée', 'Intitulé du poste modifié', 'Fonction~: Role C', 'Fonction~: Role D'],
      ['changeStatus', 'Poste modifié', 'Statut~: interne → externe', 'Statut interne/externe modifié', 'Statut~: interne', 'Statut~: externe'],
      ['changeWorkingTime', 'Quote-part de temps de travail modifiée', 'Eva~: Temps de travail~: 60~% → 50~%', 'Eva~: Quote-part de temps de travail modifiée', 'Temps de travail~: 60~% (0,6~ETP)', 'Temps de travail~: 50~% (0,5~ETP)'],
      ['changeAll', 'Poste modifié', 'Fonction modifiée · Statut~: externe → interne · Temps de travail~: 100~% → 80~%', 'Intitulé du poste modifié + Statut interne/externe modifié + Quote-part de temps de travail modifiée', 'Fonction~: sans intitulé~; Statut~: externe~; Temps de travail~: 100~% (1,0~ETP)', 'Fonction~: Role D~; Statut~: interne~; Temps de travail~: 80~% (0,8~ETP)'],
      ['pool1', 'Pool de collaborateurs', 'Dans le pool – maintien non résolu', 'Personne sans poste / maintien non résolu', 'précédemment P005 Role C, Grade 9, FRA', 'sans poste, maintien non résolu'],
      ['pool1Note', 'Pool de collaborateurs', 'Dans le pool – maintien non résolu', 'Personne sans poste / maintien non résolu', 'précédemment sans intitulé, sans classement, sans site', 'sans poste, maintien non résolu'],
      ['pool2', 'Pool de collaborateurs', 'Dans le pool – transfert prévu (§ 613a BGB)', 'Personne sans poste, transfert prévu dans le cadre du transfert d’entreprise', 'précédemment P005 Role C, Grade 9, FRA', 'sans poste, transfert prévu (Pas d’opposition (délai expiré), Poste cible P003)'],
      ['pool2Open', 'Pool de collaborateurs', 'Dans le pool – transfert prévu (§ 613a BGB)', 'Personne sans poste, transfert prévu dans le cadre du transfert d’entreprise', 'précédemment P005 Role C, Grade 9, FRA', 'sans poste, transfert prévu'],
      ['poolObjected', 'Pool de collaborateurs', 'Dans le pool – opposition § 613a al. 6', 'Personne sans poste / maintien non résolu (opposition au transfert, § 613a al. 6 BGB)', 'précédemment P005 Role C, Grade 9, FRA', 'sans poste, maintien non résolu (opposition § 613a al. 6 BGB)'],
      ['poolExternal', 'Pool de collaborateurs', 'Dans le pool – maintien non résolu', 'Personne sans poste / maintien non résolu', 'précédemment P006 Consultant, sans classement, EXT', 'sans poste, maintien non résolu'],
    ] as const
  ).map(([name, measure, badge, reason, before, after]): Row => [name, nb(measure), nb(badge), nb(reason), nb(before), nb(after)]),
}

/** Beginn und Kernaussage der rechtlichen Einordnung je Variante (englisch, französisch). */
const ASSESSMENTS: Readonly<Partial<Record<CaseName, readonly [en: string, fr: string]>>> = {
  transferPosition: [
    'The person moves to another position: an indication of a transfer within the meaning of § 95 para. 3 BetrVG, subject to consent under § 99 BetrVG.',
    'Changement de poste de la personne~: indice d’une mutation au sens du § 95 al. 3 BetrVG, soumise à l’accord selon le § 99 BetrVG.',
  ],
  transferManager: [
    'Indication of a transfer within the meaning of § 95 para. 3 BetrVG: assignment of a different area of work for an expected period of more than one month',
    'Indice d’une mutation au sens du § 95 al. 3 BetrVG~: affectation à un autre domaine d’activité pour une durée prévisible de plus d’un mois',
  ],
  regradeHigher: ['Regrading within the meaning of § 99 para. 1 BetrVG.', 'Reclassement au sens du § 99 al. 1 BetrVG.'],
  regradeUndirected: ['Grading or regrading within the meaning of § 99 para. 1 BetrVG.', 'Classement ou reclassement au sens du § 99 al. 1 BetrVG.'],
  vacancyNew: [
    'Position to be filled: the works council can demand an internal posting (§ 93 BetrVG). If a required posting is omitted, it can refuse consent to the filling of the position (§ 99 para. 2 no. 5 BetrVG).',
    'Poste à pourvoir~: le comité d’entreprise peut exiger la publication interne (§ 93 BetrVG). Si une publication requise n’a pas eu lieu, il peut refuser son accord à l’occupation du poste (§ 99 al. 2 n° 5 BetrVG).',
  ],
  partVacancy: [
    'Share of the position to be filled: the works council can demand an internal posting (§ 93 BetrVG), also as a part-time position (§ 7 para. 1 TzBfG). Part-time employees who wish to increase their working hours must be given preference if equally suitable (§ 9 TzBfG)',
    'Quote-part de poste à pourvoir~: le comité d’entreprise peut exiger la publication interne (§ 93 BetrVG), y compris en tant que poste à temps partiel (§ 7 al. 1 TzBfG). Les salariés à temps partiel qui souhaitent augmenter leur durée de travail doivent être pris en compte en priorité, à aptitude égale (§ 9 TzBfG)',
  ],
  span: [
    'The span of control exceeds 8 direct reports. Discuss the effects on leadership and workload with the employer (information and consultation rights, §§ 90, 92 BetrVG).',
    'Le périmètre d’encadrement dépasse 8 subordonnés directs. Examiner avec l’employeur les effets sur l’encadrement et la charge de travail (droits d’information et de consultation, §§ 90, 92 BetrVG).',
  ],
  arrivalNew: [
    'The person is not recorded in this position in the current state: hiring – or, if the person comes from another area of the company that is not recorded, transfer (§ 95 para. 3 BetrVG). Both are subject to consent under § 99 BetrVG.',
    'La personne n’est pas inscrite sur ce poste dans la situation actuelle~: embauche – ou, si elle provient d’un autre domaine de l’entreprise non saisi, mutation (§ 95 al. 3 BetrVG). Les deux sont soumises à l’accord selon le § 99 BetrVG.',
  ],
  arrivalExternal: [
    'Integration of an external person who is not recorded in this position in the current state: even without an employment contract with the company, this can be a hiring within the meaning of § 99 para. 1 BetrVG (for temporary agency work, § 14 para. 3 AÜG).',
    'Intégration d’une personne externe qui n’est pas inscrite sur ce poste dans la situation actuelle~: même sans contrat de travail avec l’entreprise, il peut s’agir d’une embauche au sens du § 99 al. 1 BetrVG (en cas de travail intérimaire, § 14 al. 3 AÜG).',
  ],
  externalNew: [
    'Engagement of a person who is not in an employment relationship with the employer: the works council must be informed about this and may have the underlying contracts submitted to it (§ 80 para. 2 BetrVG).',
    'Recours à une personne sans relation de travail avec l’employeur~: le comité d’entreprise doit en être informé et peut se faire présenter les contrats sous-jacents (§ 80 al. 2 BetrVG).',
  ],
  departureMoved: [
    'The position is removed; the previous occupant is recorded in another position in the target state (see the transfer there).',
    'Le poste est supprimé~; le titulaire précédent est inscrit sur un autre poste dans la situation cible (voir la mutation correspondante).',
  ],
  departurePoolRemoved: [
    'The previous occupant is listed in the employee pool without a position.',
    'Le titulaire précédent figure sans poste dans le pool de collaborateurs.',
  ],
  departureRemovedInquiry: [
    'Retention enquiry: ask the employer where the person will be employed in future – transfer to a vacant position (consent under § 99 BetrVG), dismissal (hearing under § 102 BetrVG) or other termination.',
    'Demande de maintien~: se renseigner auprès de l’employeur sur la future affectation de la personne – mutation sur un poste vacant (accord selon le § 99 BetrVG), licenciement (consultation selon le § 102 BetrVG) ou autre fin de contrat.',
  ],
  departureExternal: [
    'The external person’s assignment ends. Check the effects on personnel planning (§ 92 BetrVG)',
    'L’affectation de la personne externe prend fin. Examiner les effets sur la planification du personnel (§ 92 BetrVG)',
  ],
  departureVacant: [
    'Unfilled position is removed. Check the effects on personnel planning (§ 92 BetrVG).',
    'Le poste non pourvu est supprimé. Examiner les effets sur la planification du personnel (§ 92 BetrVG).',
  ],
  changeTitle: [
    'Check whether the changed role means that a different area of work is assigned. If so, this is a transfer within the meaning of § 95 para. 3 BetrVG (subject to consent under § 99 BetrVG).',
    'Vérifier si la modification de la fonction entraîne l’affectation à un autre domaine d’activité. Il y a alors mutation au sens du § 95 al. 3 BetrVG (soumise à l’accord selon le § 99 BetrVG).',
  ],
  changeStatus: [
    'When changing between external and internal employment, check for a hiring within the meaning of § 99 BetrVG.',
    'En cas de passage entre emploi externe et emploi interne, vérifier l’existence d’une embauche au sens du § 99 BetrVG.',
  ],
  changeWorkingTime: [
    'Changed working-time share: a permanent change to the duration or scheduling of working hours generally requires the person’s consent (amending agreement) or a dismissal with an offer of amended terms (Änderungskündigung) (hearing under § 102 BetrVG).',
    'Quote-part de temps de travail modifiée~: une modification durable de la durée ou de la répartition du temps de travail suppose en principe l’accord de la personne (avenant au contrat) ou un licenciement avec proposition de nouvelles conditions (Änderungskündigung) (consultation selon le § 102 BetrVG).',
  ],
  pool1: [
    'Person without a position, retention unresolved: ask the employer where the person will be employed in future',
    'Personne sans poste, maintien non résolu~: se renseigner auprès de l’employeur sur la future affectation de la personne',
  ],
  pool1Note: [
    'Note from the TOM planning. Person without a position, retention unresolved:',
    'Note from the TOM planning. Personne sans poste, maintien non résolu~:',
  ],
  pool2: [
    'Person without a position in the target state, transfer planned as part of a transfer of undertaking (§ 613a BGB): the employer must inform the employees before the transfer (§ 613a para. 5 BGB); they can object to the transfer (§ 613a para. 6 BGB).',
    'Personne sans poste dans la situation cible, transfert prévu dans le cadre d’un transfert d’entreprise (§ 613a BGB)~: l’employeur doit informer les salariés avant le transfert (§ 613a al. 5 BGB)~; ils peuvent s’opposer au transfert (§ 613a al. 6 BGB).',
  ],
  poolObjected: [
    'The person has objected to the transfer of their employment relationship (§ 613a para. 6 BGB): the employment relationship does not transfer and continues with the former employer. Person without a position,',
    'La personne a fait opposition au transfert de son contrat de travail (§ 613a al. 6 BGB)~: le contrat de travail n’est pas transféré et se poursuit chez l’ancien employeur. Personne sans poste,',
  ],
  poolExternal: [
    'External person without a position: the assignment ends or is unresolved.',
    'Personne externe sans poste~: son affectation prend fin ou n’est pas clarifiée.',
  ],
}

// Rückmeldungen nach Aktionen ---------------------------------------------------------------------------------------------

const TARGET = node('P012', { personnelNumber: 'b1', grade: 11 })
const MEASURE_FINDINGS: DiffFinding[] = [
  {
    ...base('P012'),
    kind: 'VERSETZUNG_99',
    reasons: ['STELLEN_WECHSEL'],
    fromNodeId: 'P005',
    oldManagerId: null,
    newManagerId: null,
    oldDepartment: '',
    newDepartment: '',
    oldLocation: 'FRA',
    newLocation: 'FRA',
  },
  { ...base('P012'), kind: 'HOEHERGRUPPIERUNG', oldGrade: 9, newGrade: 11 },
  // Prüfpunkte anderer Stellen gehören nicht in die Rückmeldung.
  { ...base('P099'), kind: 'RUECKGRUPPIERUNG', oldGrade: 14, newGrade: 11 },
]
const OTHER_FINDINGS: DiffFinding[] = [
  { ...base('P012'), kind: 'RUECKGRUPPIERUNG', oldGrade: 14, newGrade: 11 },
  { ...base('P012'), kind: 'EINGRUPPIERUNG', oldGrade: null, newGrade: 9 },
  { ...base('P012'), kind: 'ZUGANG_99', isNewPosition: true, personName: 'Alpha', previousPersonName: '' },
]

/** Alle Rückmeldungen in einer Sprache: jede Verzweigung der Funktionen mindestens einmal. */
function toastTexts(locale: Locale): string[] {
  const occupation = { target: TARGET, previousId: 'P005', findings: MEASURE_FINDINGS, locale }
  const assignment = { target: TARGET, findings: MEASURE_FINDINGS, locale }
  const texts = [
    describeOccupation({ ...occupation, backfill: true }),
    describeOccupation({ ...occupation, backfill: false }),
    describeOccupation({ ...occupation, backfill: true, stays: 'Beta', person: 'Eva' }),
    describeOccupation({ ...occupation, backfill: false, findings: [] }),
    describeOccupation({ ...occupation, backfill: true, findings: OTHER_FINDINGS }),
    ...[0, 1, 3].map((remaining) => describePoolAssignment({ ...assignment, remaining })),
    describePoolAssignment({ ...assignment, remaining: 2, findings: OTHER_FINDINGS, person: 'Eva' }),
    describePoolMove('Alpha', true, locale),
    describePoolMove('Alpha', false, locale),
    describeObjection('Alpha', 1, 30, undefined, locale),
    describeObjection('Alpha', 31, 30, 'Continued employment note.', locale),
    ...([null, 1, 2] as const).map((fromPool) => describeSuggestionAccepted({ ...assignment, person: 'Alpha', fromPool })),
  ]
  for (const mode of ['VACATE', 'DISSOLVE', 'REMOVE'] as const) {
    for (const stays of [undefined, 'Beta']) {
      for (const transfer of [false, true]) texts.push(describeRelease(mode, 'P005', 'Alpha', stays, transfer, locale))
    }
  }
  return texts
}

const OTHER_NODES: EmployeeNode[] = [OLD_NODES[2], OLD_NODES[3], OLD_NODES[4], OLD_NODES[6]]

/** Alle Beschriftungen der Hilfsfunktionen in einer Sprache. */
function labelTexts(locale: Locale): string[] {
  return [
    ...OTHER_NODES.flatMap((entry) => [nodeLabel(entry, locale), positionName(entry, locale), nodeLabelWithNumber(entry, locale)]),
    formerPositionLabel({ oldNodeId: 'P005', oldTitle: '', oldGrade: null, oldLocation: '' }, locale),
    formerPositionLabel({ oldNodeId: 'P005', oldTitle: 'Role C', oldGrade: 9, oldLocation: 'FRA' }, locale),
    managerLabel(null, OLD, locale),
    managerLabel('P001', OLD, locale),
    ...['FRA', 'HAN', 'EXT', 'XXX', ''].map((code) => formatLocation(code, locale)),
    ...[null, 9].flatMap((grade) => [formatGrade(grade, locale), shortGrade(grade, locale)]),
  ]
}

function findingTexts(locale: Locale): string[] {
  return caseNames.flatMap((name) => Object.values(describeCase(name, locale)))
}

const allTexts = (locale: Locale) => [...findingTexts(locale), ...toastTexts(locale), ...labelTexts(locale)]

// Prüfungen -----------------------------------------------------------------------------------------------------------------

/** Deutsche Textbausteine des Bereichs (ab acht Zeichen), die in keinem Text der Sprache vorkommen. */
function germanFragments(locale: 'en' | 'fr'): string[] {
  const dictionary = (language: Locale) => TEXTS[language]
  const translated = [...renderAll(dictionary, locale).values()].map(({ text }) => text).join('\n')
  return germanOnlyFragments(dictionary, locale).filter((fragment) => !translated.includes(fragment))
}

const digitsOf = (text: string) => (text.match(/\d+/g) ?? []).sort()
const lawsOf = (text: string) => (text.match(/\b(?:BetrVG|BGB|KSchG|TzBfG|AÜG)\b/g) ?? []).sort()

describe('describeFinding: Deutsch bleibt unverändert', () => {
  it('gibt ohne Sprache und mit „de“ dieselben Texte, für jede Art und Variante', () => {
    expect(caseNames).toHaveLength(Object.keys(CASES).length)
    for (const name of caseNames) expect(describeCase(name), name).toEqual(describeCase(name, 'de'))
  })

  it('deckt jede Art von Prüfpunkt ab', () => {
    const kinds: Record<FindingKind, true> = {
      VERSETZUNG_99: true,
      HOEHERGRUPPIERUNG: true,
      RUECKGRUPPIERUNG: true,
      EINGRUPPIERUNG: true,
      NEUE_STELLE_93: true,
      FUEHRUNGSSPANNE: true,
      ZUGANG_99: true,
      FREMDPERSONAL_92: true,
      WEGFALL: true,
      STELLENAENDERUNG: true,
      VERBLEIB_POOL: true,
    }
    const covered = new Set<string>(caseNames.map((name) => CASES[name].kind))
    expect([...covered].sort()).toEqual(Object.keys(kinds).sort())
    // Jede Variante hat eine englische und eine französische Erwartung.
    for (const locale of ['en', 'fr'] as const) expect(EXPECTED[locale].map(([name]) => name).sort()).toEqual([...caseNames].sort())
  })

  it('lautet wie die bisherigen deutschen Literale (Stichprobe)', () => {
    expect(describeCase('transferPosition')).toMatchObject({
      measure: 'Versetzung',
      badge: '§ 99 Versetzung: Stellenwechsel von P002',
      reason: 'Wechsel auf eine andere Stelle (bisher P002)',
      before: 'Stelle: P002 Beta (Role B)',
      after: 'Stelle: P003 Hana (Role V)',
    })
    expect(describeCase('transferAll')).toMatchObject({
      badge: 'Eva: § 99 Versetzung: künftig ohne Führungskraft · Abteilung ohne Angabe · Standort ohne Angabe',
      reason:
        'Eva: Disziplinarischer Führungswechsel + Wechsel der Abteilung/Einheit (Dept A → ohne Angabe) + Standortwechsel (FRA → ohne Angabe)',
      before: 'Führungskraft: P001 Alpha (Head); Abteilung: Dept A; Standort: Frankfurt am Main (FRA)',
      after: 'Führungskraft: keine (oberste Ebene); Abteilung: ohne Angabe; Standort: ohne Angabe',
    })
    expect(describeCase('regradeUndirected')).toMatchObject({
      badge: 'Eva: Eingruppierung geändert: ohne → G9',
      reason: 'Eva: ohne Eingruppierung → Grade 9',
      assessment:
        'Ein- bzw. Umgruppierung i. S. d. § 99 Abs. 1 BetrVG. Zu prüfen ist die zutreffende Einreihung in die geltende Vergütungsordnung (Mitbeurteilungsrecht des Betriebsrats).',
    })
    expect(describeCase('partVacancy')).toMatchObject({
      measure: 'Teilvakanz (freier Stellenanteil)',
      badge: 'Teilvakanz 60 % (0,6 FTE) – Ausschreibung § 93 / Aufstockung § 9 TzBfG prüfen',
      reason:
        'Freier Stellenanteil von 60 % (0,6 FTE) auf der weiterhin besetzten Stelle (frei geworden durch den Weggang von Eva)',
      before: 'Eva / Finn: 100 % von 100 % besetzt',
      after: 'Finn: 40 % von 100 % besetzt, 60 % offen',
    })
    expect(describeCase('arrivalShared')).toMatchObject({
      badge: '§ 99 Einstellung/Eingruppierung: zusätzlich besetzt',
      reason: 'Person kommt zur teilbesetzten Stelle hinzu (weiter dort: Eva)',
      before: 'besetzt mit Eva',
      after: 'besetzt mit Hana (Grade 9), weiter Eva',
    })
    expect(describeCase('externalStatus')).toMatchObject({
      badge: 'Wird extern geführt – § 92 / § 80 Abs. 2 prüfen',
      before: 'intern geführt',
      after: 'extern geführt',
    })
    expect(describeCase('departureAssignmentInquiry')).toMatchObject({
      measure: 'Besetzung entfällt',
      badge: 'Bisherige Besetzung entfällt: Gamma – Verbleibsanfrage',
      after: 'nicht mehr auf dieser Stelle',
    })
    expect(describeCase('changeAll')).toMatchObject({
      badge: 'Funktion geändert · Status: extern → intern · Arbeitszeit: 100 % → 80 %',
      before: 'Funktion: ohne Bezeichnung; Status: extern; Arbeitszeit: 100 % (1,0 FTE)',
      after: 'Funktion: Role D; Status: intern; Arbeitszeit: 80 % (0,8 FTE)',
    })
    expect(describeCase('pool2')).toMatchObject({
      badge: 'Im Pool – Übergang vorgesehen (§ 613a BGB)',
      after: 'ohne Planstelle, Übergang vorgesehen (Kein Widerspruch (Frist abgelaufen), Zielstelle P003)',
    })
    expect(describeCase('span').reason).toBe('Mehr als 8 direkte Mitarbeitende')
    expect(describeCase('pool1Note').assessment).toMatch(/^Note from the TOM planning\. Person ohne Planstelle, Verbleib ungeklärt: /)
  })

  it('führt die Wörterbuchtexte der Standorte und Zustimmungsstände wie die bisherigen Konstanten', () => {
    expect(TEXTS.de.labels.locations).toEqual(LOCATION_LABELS)
    expect(TEXTS.de.pool.consent).toEqual(TRANSFER_CONSENT_LABELS)
    for (const [code, label] of Object.entries(LOCATION_LABELS)) expect(formatLocation(code)).toBe(`${label} (${code})`)
  })

  it('nennt die Standorte in jeder Sprache wie das Wörterbuch der Oberfläche', () => {
    for (const locale of ['de', 'en', 'fr'] as const) expect(TEXTS[locale].labels.locations).toEqual(MESSAGES[locale].locations)
  })
})

describe.each(['en', 'fr'] as const)('Prüfpunkte, Rückmeldungen und Beschriftungen auf %s', (locale) => {
  const rows = EXPECTED[locale]

  it.each(rows.map((row) => [row[0], row] as const))('übersetzt „%s“', (_name, [name, measure, badge, reason, before, after]) => {
    expect(describeCase(name, locale)).toMatchObject({ measure, badge, reason, before, after })
  })

  it('beginnt die rechtliche Einordnung mit dem erwarteten Wortlaut', () => {
    const index = locale === 'en' ? 0 : 1
    for (const [name, starts] of Object.entries(ASSESSMENTS) as [CaseName, readonly [string, string]][]) {
      const expected = nb(starts[index])
      expect(describeCase(name, locale).assessment, name).toContain(expected)
    }
    expect(describeCase('arrivalNew', locale).assessment).toContain(
      locale === 'en' ? 'The grading (Grade 9) is part of the measure' : nb('Le classement (Grade 9) fait partie de la mesure~:'),
    )
    expect(describeCase('arrivalNoGrade', locale).assessment).toContain(
      locale === 'en'
        ? 'No grading is recorded for the position (e.g. a position outside the collective pay scale (AT))'
        : 'Aucun classement n’est saisi pour le poste (p. ex. poste hors convention collective (AT))',
    )
    // Der Zusatz zum Ersatz von Eigenpersonal steht nur bei Eigenpersonal und beim Wechsel des Status.
    const note = '§ 92a BetrVG'
    expect(describeCase('externalOwn', locale).assessment).toContain(note)
    expect(describeCase('externalStatus', locale).assessment).toContain(note)
    expect(describeCase('externalNew', locale).assessment).not.toContain(note)
  })

  it('hat in jedem Text Inhalt, ohne doppelte Leerzeichen und ohne Reste von Platzhaltern', () => {
    const texts = allTexts(locale)
    expect(texts.length).toBeGreaterThan(300)
    for (const text of texts) {
      expect(text.trim()).not.toBe('')
      expect(text).toBe(text.trim())
      expect(text).not.toMatch(/undefined|NaN|\[object|\$\{/)
      expect(text).not.toMatch(/ {2,}/)
    }
  })

  it('lässt bei neutralen Daten keinen deutschen Textbaustein stehen (und der Prüfer ist nicht blind)', () => {
    const fragments = germanFragments(locale)
    expect(fragments.length).toBeGreaterThan(100)
    const found = allTexts(locale).flatMap((text) => fragments.filter((fragment) => text.includes(fragment)))
    expect(found).toEqual([])
    // Gegenprobe: In den deutschen Texten stehen sie.
    const german = allTexts('de').join('\n')
    expect(fragments.filter((fragment) => german.includes(fragment)).length).toBeGreaterThan(50)
  })

  it('übernimmt jede Zahl und jeden Gesetzesverweis des deutschen Textes (Paragrafen, Absätze, Grades, Anteile)', () => {
    for (const name of caseNames) {
      const german = describeCase(name, 'de')
      const translated = describeCase(name, locale)
      for (const field of FIELDS) {
        expect(digitsOf(translated[field]), `${name}.${field}`).toEqual(digitsOf(german[field]))
        expect(lawsOf(translated[field]), `${name}.${field}`).toEqual(lawsOf(german[field]))
      }
    }
    const germanToasts = toastTexts('de')
    toastTexts(locale).forEach((text, index) => {
      expect(digitsOf(text), text).toEqual(digitsOf(germanToasts[index]))
      expect(lawsOf(text), text).toEqual(lawsOf(germanToasts[index]))
    })
  })

  it('unterscheidet sich von der deutschen Fassung in Maßnahme, Badge und Einordnung', () => {
    for (const name of caseNames) {
      const german = describeCase(name, 'de')
      const translated = describeCase(name, locale)
      for (const field of ['measure', 'badge', 'assessment'] as const) expect(translated[field], `${name}.${field}`).not.toBe(german[field])
    }
  })

  it('schreibt Zahlen und Typografie der Sprache', () => {
    const texts = allTexts(locale)
    if (locale === 'en') {
      expect(describeCase('partVacancy', 'en').badge).toContain('60% (0.6 FTE)')
      expect(describeCase('changeAll', 'en').before).toContain('100% (1.0 FTE)')
      for (const text of texts) {
        expect(text).not.toMatch(/\d %/)
        expect(text).not.toContain('\u00A0')
      }
    } else {
      expect(describeCase('partVacancy', 'fr').badge).toContain('60\u00A0% (0,6\u00A0ETP)')
      expect(describeCase('changeAll', 'fr').before).toContain('100\u00A0% (1,0\u00A0ETP)')
      for (const text of texts) {
        expect(text).not.toMatch(/ [:;!?%]/)
        expect(text).not.toMatch(/\d %/)
        expect(text).not.toMatch(/[^\s\u00A0\u202F\d]:(?!\d)/)
      }
      // Auch zwischen Zahl und Einheit steht ein geschütztes Leerzeichen.
      expect(describeCase('partVacancy', 'fr').reason).not.toMatch(/\d ETP/)
    }
    // Deutsch bleibt bei der bisherigen Schreibweise.
    expect(describeCase('partVacancy', 'de').badge).toContain('60 % (0,6 FTE)')
  })

  it('stellt die Person bei geteilten Stellen voran und beugt die Zahl der direkten Mitarbeitenden', () => {
    const prefix = locale === 'en' ? 'Eva: ' : 'Eva\u00A0: '
    expect(describeCase('transferAll', locale).badge.startsWith(prefix)).toBe(true)
    expect(describeCase('transferAll', locale).reason.startsWith(prefix)).toBe(true)
    // Zugang nennt die Person nicht im Badge: Der Text beschreibt die Zugehende bereits selbst.
    expect(describeCase('arrivalShared', locale).badge.startsWith(prefix)).toBe(false)
    const reports = TEXTS[locale].span.reports
    expect([0, 1, 2, 9].map((count) => reports(count))).toEqual(
      locale === 'en'
        ? ['0 direct reports', '1 direct report', '2 direct reports', '9 direct reports']
        : ['0 subordonné direct', '1 subordonné direct', '2 subordonnés directs', '9 subordonnés directs'],
    )
  })
})

describe('Rückmeldungen nach Aktionen', () => {
  const occupation = { target: TARGET, previousId: 'P005', findings: MEASURE_FINDINGS }
  const assignment = { target: TARGET, findings: MEASURE_FINDINGS }
  const person = 'Alpha [b1]'

  it('meldet auf Englisch das Besetzen einer Vakanz mit den erkannten Maßnahmen', () => {
    const detected = '§ 99 transfer, higher grading G9 → G11 detected'
    const en = { locale: 'en' } as const
    expect(describeOccupation({ ...occupation, backfill: true, ...en })).toBe(
      `P012 filled by ${person} (${detected}). P005 becomes vacant for backfilling (check posting § 93).`,
    )
    expect(describeOccupation({ ...occupation, backfill: false, ...en })).toBe(`P012 filled by ${person} (${detected}). P005 is removed.`)
    expect(describeOccupation({ ...occupation, backfill: true, stays: 'Beta', person: 'Eva', ...en })).toBe(
      `P012 filled by Eva (${detected}). P005 remains filled by Beta; the share that has become free is a part-vacancy (check posting § 93 / increase in hours § 9 TzBfG).`,
    )
    expect(describeOccupation({ ...occupation, backfill: false, findings: [], ...en })).toContain('(no measure subject to consent detected)')
    expect(describeOccupation({ ...occupation, backfill: false, findings: OTHER_FINDINGS, ...en })).toContain(
      '(§ 99 lower grading G14 → G11, grading/regrading none → G9, hiring/arrival detected)',
    )
  })

  it('meldet auf Französisch das Besetzen einer Vakanz mit den erkannten Maßnahmen', () => {
    const detected = nb('mesures détectées~: § 99 mutation, reclassement à la hausse G9 → G11')
    const fr = { locale: 'fr' } as const
    expect(describeOccupation({ ...occupation, backfill: true, ...fr })).toBe(
      `P012 pourvu par ${person} (${detected}). P005 devient vacant, à repourvoir (vérifier la publication § 93).`,
    )
    expect(describeOccupation({ ...occupation, backfill: false, ...fr })).toBe(`P012 pourvu par ${person} (${detected}). P005 est supprimé.`)
    expect(describeOccupation({ ...occupation, backfill: true, stays: 'Beta', person: 'Eva', ...fr })).toBe(
      nb(`P012 pourvu par Eva (${detected}). P005 reste occupé par Beta~; la quote-part libérée est une vacance partielle (vérifier la publication § 93 / augmentation du temps de travail § 9 TzBfG).`),
    )
    expect(describeOccupation({ ...occupation, backfill: false, findings: [], ...fr })).toContain('(aucune mesure soumise à accord détectée)')
    expect(describeOccupation({ ...occupation, backfill: false, findings: OTHER_FINDINGS, ...fr })).toContain(
      nb('(mesures détectées~: § 99 reclassement à la baisse G14 → G11, classement/reclassement sans → G9, embauche/arrivée)'),
    )
  })

  it('meldet das Besetzen aus dem Pool mit der Zahl der verbleibenden Personen (null, eine, mehrere)', () => {
    const remaining = (count: number, locale: Locale) => describePoolAssignment({ ...assignment, remaining: count, locale })
    expect(remaining(0, 'en')).toBe(
      `P012 filled from the pool by ${person} (§ 99 transfer, higher grading G9 → G11 detected). The employee pool is now empty.`,
    )
    expect(remaining(1, 'en')).toMatch(/ 1 person remains in the employee pool\.$/)
    expect(remaining(3, 'en')).toMatch(/ 3 persons remain in the employee pool\.$/)
    expect(describePoolAssignment({ ...assignment, remaining: 1, person: 'Eva', locale: 'en' })).toContain('P012 filled from the pool by Eva (')

    expect(remaining(0, 'fr')).toBe(
      nb(`P012 pourvu depuis le pool par ${person} (mesures détectées~: § 99 mutation, reclassement à la hausse G9 → G11). Le pool de collaborateurs est maintenant vide.`),
    )
    expect(remaining(1, 'fr')).toMatch(/ Il reste 1 personne dans le pool de collaborateurs\.$/)
    expect(remaining(3, 'fr')).toMatch(/ Il reste 3 personnes dans le pool de collaborateurs\.$/)
  })

  it('meldet das Entfernen einer besetzten Stelle: alle Modi, Pool 1 und Pool 2, mit und ohne verbleibende Personen', () => {
    const release = (locale: Locale, mode: 'VACATE' | 'DISSOLVE' | 'REMOVE', stays?: string, transfer = false) =>
      describeRelease(mode, 'P005', 'Alpha', stays, transfer, locale)
    const note = '(check posting § 93 / increase in hours § 9 TzBfG)'

    expect(release('en', 'VACATE')).toBe('P005 is now vacant (check posting § 93). Alpha is in the employee pool (no position, retention unresolved).')
    expect(release('en', 'DISSOLVE')).toBe('P005 is removed. Alpha is in the employee pool (no position, retention unresolved).')
    expect(release('en', 'REMOVE')).toBe('P005 and Alpha are removed (no pool). In the comparison this counts as a removal.')
    expect(release('en', 'VACATE', undefined, true)).toBe(
      'P005 is now vacant (check posting § 93). Alpha is in Pool 2 (transfer to the new employer, § 613a BGB; no staff reduction).',
    )
    expect(release('en', 'DISSOLVE', undefined, true)).toBe(
      'P005 is removed. Alpha is in Pool 2 (transfer to the new employer, § 613a BGB; no staff reduction).',
    )
    expect(release('en', 'VACATE', 'Beta')).toBe(
      `Alpha is in the employee pool (no position, retention unresolved). P005 remains filled by Beta; the share that has become free is a part-vacancy ${note}.`,
    )
    expect(release('en', 'VACATE', 'Beta', true)).toContain('Alpha is in Pool 2 (')
    expect(release('en', 'REMOVE', 'Beta')).toBe(
      `Alpha is removed (no pool). P005 remains filled by Beta; the share that has become free is a part-vacancy ${note}.`,
    )
    // Das Auflösen betrifft immer die ganze Stelle.
    expect(release('en', 'DISSOLVE', 'Beta')).toBe(release('en', 'DISSOLVE'))

    expect(release('fr', 'VACATE')).toBe('P005 est désormais vacant (vérifier la publication § 93). Alpha se trouve dans le pool de collaborateurs (sans poste, maintien non résolu).')
    expect(release('fr', 'DISSOLVE')).toBe('P005 est supprimé. Alpha se trouve dans le pool de collaborateurs (sans poste, maintien non résolu).')
    expect(release('fr', 'REMOVE')).toBe(
      'P005 et Alpha ne figurent plus dans la situation cible (pas de pool). Dans la comparaison, cela compte comme une suppression.',
    )
    expect(release('fr', 'VACATE', undefined, true)).toBe(
      nb('P005 est désormais vacant (vérifier la publication § 93). Alpha se trouve dans le Pool 2 (transfert au nouvel employeur, § 613a BGB~; pas de réduction d’effectifs).'),
    )
    expect(release('fr', 'VACATE', 'Beta')).toBe(
      nb('Alpha se trouve dans le pool de collaborateurs (sans poste, maintien non résolu). P005 reste occupé par Beta~; la quote-part libérée est une vacance partielle (vérifier la publication § 93 / augmentation du temps de travail § 9 TzBfG).'),
    )
    expect(release('fr', 'REMOVE', 'Beta')).toMatch(/^Alpha ne figure plus dans la situation cible \(pas de pool\)\. P005 reste occupé par Beta/)
    expect(release('fr', 'DISSOLVE', 'Beta')).toBe(release('fr', 'DISSOLVE'))
  })

  it('meldet das Verschieben zwischen den Pools und den Widerspruch mit dem Prüfhinweis zur Weiterbeschäftigung', () => {
    expect(describePoolMove('Alpha', true, 'en')).toBe(
      'Alpha is now in Pool 2 (transfer to the new employer, § 613a BGB): no staff reduction, no retention enquiry.',
    )
    expect(describePoolMove('Alpha', false, 'en')).toBe(
      'Alpha is now in Pool 1 (no position, retention unresolved): counts towards the retention enquiries (§ 111 BetrVG) and for continued employment (§ 102 para. 3 no. 3 BetrVG).',
    )
    expect(describePoolMove('Alpha', true, 'fr')).toBe(
      nb('Alpha se trouve désormais dans le Pool 2 (transfert au nouvel employeur, § 613a BGB)~: pas de réduction d’effectifs, pas de demande de maintien.'),
    )
    expect(describePoolMove('Alpha', false, 'fr')).toBe(
      nb('Alpha se trouve désormais dans le Pool 1 (sans poste, maintien non résolu)~: la personne est prise en compte dans les demandes de maintien (§ 111 BetrVG) et pour le maintien dans l’emploi (§ 102 al. 3 n° 3 BetrVG).'),
    )

    expect(describeObjection('Alpha [b1]', 1, 30, undefined, 'en')).toBe(
      'Alpha [b1] has objected to the transfer (§ 613a para. 6 BGB) and is now in Pool 1 (retention unresolved with the former employer). Retention enquiries within the works council’s jurisdiction: 1 of 30 (guideline value § 111 BetrVG).',
    )
    expect(describeObjection('Alpha', 31, 30, 'Check continued employment: 1 employee.', 'en')).toMatch(
      /31 of 30 \(guideline value § 111 BetrVG\)\. Check continued employment: 1 employee\.$/,
    )
    expect(describeObjection('Alpha [b1]', 1, 30, undefined, 'fr')).toBe(
      nb('Alpha [b1] a fait opposition au transfert (§ 613a al. 6 BGB) et se trouve désormais dans le Pool 1 (maintien non résolu chez l’ancien employeur). Demandes de maintien dans le périmètre de compétence du comité d’entreprise~: 1 sur 30 (valeur indicative § 111 BetrVG).'),
    )
    expect(describeObjection('Alpha', 31, 30, 'Vérifier le maintien.', 'fr')).toMatch(/31 sur 30 \(valeur indicative § 111 BetrVG\)\. Vérifier le maintien\.$/)
  })

  it('meldet das Übernehmen eines Besetzungsvorschlags, je nach Herkunft aus Pool 1, Pool 2 oder keinem Pool', () => {
    const accepted = (locale: Locale, fromPool: 1 | 2 | null) =>
      describeSuggestionAccepted({ ...assignment, person, fromPool, locale })

    expect(accepted('en', 2)).toBe(
      `P012 filled by ${person} (staffing proposal § 613a accepted; § 99 transfer, higher grading G9 → G11 detected). ${person} has been removed from Pool 2.`,
    )
    expect(accepted('en', 1)).toMatch(/has been removed from Pool 1\.$/)
    expect(accepted('en', null)).toMatch(/detected\)\.$/)
    expect(accepted('fr', 2)).toBe(
      nb(`P012 pourvu par ${person} (proposition d’affectation § 613a acceptée~; mesures détectées~: § 99 mutation, reclassement à la hausse G9 → G11). ${person} ne figure plus dans le Pool 2.`),
    )
    expect(accepted('fr', 1)).toMatch(/ne figure plus dans le Pool 1\.$/)
    expect(accepted('fr', null)).toMatch(/G11\)\.$/)
  })

  it('verwendet ohne Sprache die deutschen Rückmeldungen', () => {
    expect(describeOccupation({ ...occupation, backfill: true })).toBe(
      'P012 mit Alpha [b1] besetzt (§ 99 Versetzung, Höhergruppierung G9 → G11 erkannt). P005 wird zur Nachbesetzung vakant (Ausschreibung § 93 prüfen).',
    )
    expect(toastTexts('de')).toHaveLength(toastTexts('en').length)
    expect(describeSuggestionAccepted({ ...assignment, person, fromPool: 1 })).toMatch(/ist aus Pool 1 entfernt\.$/)
  })
})

describe('Beschriftungen von Stellen, Personen, Standorten und Grades', () => {
  const vacantTitled = OLD_NODES[2]
  const vacantUntitled = OLD_NODES[3]
  const named = OLD_NODES[4]

  it('beschriftet Stellen in jeder Sprache; Namen und Bezeichnungen bleiben unverändert', () => {
    expect([nodeLabel(vacantTitled), nodeLabel(vacantTitled, 'en'), nodeLabel(vacantTitled, 'fr')]).toEqual([
      'P003 Role V (vakant)',
      'P003 Role V (vacant)',
      'P003 Role V (vacant)',
    ])
    expect([nodeLabel(vacantUntitled), nodeLabel(vacantUntitled, 'en'), nodeLabel(vacantUntitled, 'fr')]).toEqual([
      'P004 Stelle (vakant)',
      'P004 Position (vacant)',
      'P004 Poste (vacant)',
    ])
    expect([positionName(vacantTitled), positionName(vacantTitled, 'en'), positionName(vacantTitled, 'fr')]).toEqual([
      'P003 (vakant)',
      'P003 (vacant)',
      'P003 (vacant)',
    ])
    for (const locale of ['de', 'en', 'fr'] as const) {
      expect(nodeLabel(named, locale)).toBe('P005 Gamma (Role C)')
      expect(positionName(named, locale)).toBe('P005 Gamma')
      expect(nodeLabelWithNumber(named, locale)).toBe('P005 Gamma [b1] (Role C)')
      // Der Name der Person ist Nutzerdaten: Die Sprache ändert ihn nicht.
      expect(personLabel(named, locale)).toBe('Gamma [b1]')
    }
    expect(nodeLabelWithNumber(vacantUntitled, 'fr')).toBe('P004 Poste (vacant)')
    expect(nodeLabelWithNumber(vacantTitled, 'en')).toBe(nodeLabel(vacantTitled, 'en'))
  })

  it('beschriftet die bisherige Stelle einer Person im Pool', () => {
    const empty = { oldNodeId: 'P005', oldTitle: ' ', oldGrade: null, oldLocation: '' }
    const filled = { oldNodeId: 'P005', oldTitle: 'Role C', oldGrade: 9, oldLocation: 'FRA' }
    expect(formerPositionLabel(empty)).toBe('P005 ohne Bezeichnung, ohne Eingruppierung, ohne Standort')
    expect(formerPositionLabel(empty, 'en')).toBe('P005 untitled, no grading, no location')
    expect(formerPositionLabel(empty, 'fr')).toBe('P005 sans intitulé, sans classement, sans site')
    for (const locale of ['de', 'en', 'fr'] as const) expect(formerPositionLabel(filled, locale)).toBe('P005 Role C, Grade 9, FRA')
  })

  it('beschriftet Führungskraft, Standort und Grade', () => {
    expect([managerLabel(null, OLD), managerLabel(null, OLD, 'en'), managerLabel(null, OLD, 'fr')]).toEqual([
      'keine (oberste Ebene)',
      'none (top level)',
      'aucun (niveau supérieur)',
    ])
    for (const locale of ['de', 'en', 'fr'] as const) {
      expect(managerLabel('P001', OLD, locale)).toBe('P001 Alpha (Head)')
      expect(managerLabel('P404', OLD, locale)).toBe('P404')
    }

    expect(['', 'FRA', 'HAN', 'EXT'].map((code) => formatLocation(code, 'de'))).toEqual([
      'ohne Angabe',
      'Frankfurt am Main (FRA)',
      'Hannover (HAN)',
      'Extern (EXT)',
    ])
    expect(['', 'FRA', 'HAN', 'EXT'].map((code) => formatLocation(code, 'en'))).toEqual([
      'not specified',
      'Frankfurt am Main (FRA)',
      'Hanover (HAN)',
      'External (EXT)',
    ])
    expect(['', 'FRA', 'HAN', 'EXT'].map((code) => formatLocation(code, 'fr'))).toEqual([
      'non renseigné',
      'Francfort-sur-le-Main (FRA)',
      'Hanovre (HAN)',
      'Externe (EXT)',
    ])
    // Unbekannte Kürzel bleiben, wie sie sind – auch solche, die Eigenschaften von Objekten heißen.
    for (const locale of ['de', 'en', 'fr'] as const) {
      expect(formatLocation('XXX', locale)).toBe('XXX')
      expect(formatLocation('constructor', locale)).toBe('constructor')
    }

    expect([null, 9].map((grade) => formatGrade(grade))).toEqual(['ohne Eingruppierung', 'Grade 9'])
    expect([null, 9].map((grade) => formatGrade(grade, 'en'))).toEqual(['no grading', 'Grade 9'])
    expect([null, 9].map((grade) => formatGrade(grade, 'fr'))).toEqual(['sans classement', 'Grade 9'])
    expect([null, 11].map((grade) => shortGrade(grade))).toEqual(['ohne', 'G11'])
    expect([null, 11].map((grade) => shortGrade(grade, 'en'))).toEqual(['none', 'G11'])
    expect([null, 11].map((grade) => shortGrade(grade, 'fr'))).toEqual(['sans', 'G11'])
  })
})
