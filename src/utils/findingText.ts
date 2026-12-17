import type { DiffFinding, EmployeeNode, ExternalStaffFinding, FindingKind, PoolFinding, PoolPerson } from '../types.ts'
import { TEXTS } from '../i18n/areas/findings.ts'
import { formatDateFor, formatFteFor, formatPercentFor } from '../i18n/format.ts'
import type { Locale } from '../i18n/locale.ts'
import { MAX_DIRECT_REPORTS, calculateObjectionDeadline, displayName, isStaffReduction, isVacant } from './betrvg.ts'
import { occupancyOf } from './occupancy.ts'
import type { ObjectionOutcome, ReleaseMode, Withdrawal } from './pool.ts'

export type NodeIndex = ReadonlyMap<string, EmployeeNode>

/**
 * Texte zu einem Prüfpunkt, gemeinsam genutzt von Oberfläche und Beschlussvorlage. Die Beschlussvorlage nutzt immer die
 * deutsche Fassung (Standard); die Oberfläche zeigt den Text in der gewählten Sprache. Alle Wortlaute stehen im
 * Wörterbuchbereich `findings` (`src/i18n/areas/findings.ts`).
 */
export interface FindingText {
  /** Bezeichnung der Maßnahme, z. B. 'Versetzung' */
  measure: string
  /** Kurztext für das Badge an der Kachel */
  badge: string
  /** Auslöser in einem Satzteil */
  reason: string
  /** Bisheriger Zustand */
  before: string
  /** Geplanter Zustand */
  after: string
  /** Rechtliche Einordnung und Prüfhinweis */
  assessment: string
}

export function nodeLabel(node: EmployeeNode, locale: Locale = 'de'): string {
  const title = node.title.trim()
  const labels = TEXTS[locale].labels
  if (isVacant(node)) return `${node.id} ${title || labels.position} (${labels.vacant})`
  return title ? `${node.id} ${displayName(node)} (${title})` : `${node.id} ${displayName(node)}`
}

/** „P007 Gregor Exempel“ bzw. „P009 (vakant)“: Stelle mit Person, aber ohne Bezeichnung, für die Meldungen der Prüfungen. */
export function positionName(node: EmployeeNode, locale: Locale = 'de'): string {
  return isVacant(node) ? `${node.id} (${TEXTS[locale].labels.vacant})` : `${node.id} ${displayName(node)}`
}

/**
 * Name der Person mit Personalnummer, z. B. „Emil Probe [b10003]“; ohne Namen nur die Personalnummer, bei Vakanz leer.
 * Die Angabe ist Nutzerdaten und wird nicht übersetzt; `_locale` steht nur für die einheitliche Aufrufform der Hilfsfunktionen.
 */
export function personLabel(node: EmployeeNode, _locale?: Locale): string {
  const name = displayName(node)
  return node.personnelNumber && node.name.trim() !== '' ? `${name} [${node.personnelNumber}]` : name
}

/** Stelle mit Person und Personalnummer für Auswahllisten, z. B. „P005 Emil Probe [b10003] (Sachbearbeiter)“. */
export function nodeLabelWithNumber(node: EmployeeNode, locale: Locale = 'de'): string {
  if (isVacant(node)) return nodeLabel(node, locale)
  const title = node.title.trim()
  return title ? `${node.id} ${personLabel(node)} (${title})` : `${node.id} ${personLabel(node)}`
}

/** Person im Mitarbeiter-Pool mit Personalnummer, z. B. „Emil Probe [b10003]“; ohne Namen nur die Personalnummer. */
export function poolPersonLabel(person: Pick<PoolPerson, 'name' | 'personnelNumber'>): string {
  const name = person.name.trim()
  const number = (person.personnelNumber ?? '').trim()
  if (name === '') return number
  return number ? `${name} [${number}]` : name
}

/** Wie `poolPersonLabel`, für den Befund: Dort steht ohne Namen schon die Personalnummer als Name. */
export function poolFindingLabel(finding: PoolFinding): string {
  const number = finding.personnelNumber
  return number && number !== finding.personName ? `${finding.personName} [${number}]` : finding.personName
}

/** Bisherige Stelle einer Person im Pool, z. B. „P005 Sachbearbeiter, Grade 9, FRA“. */
export function formerPositionLabel(
  person: {
    oldNodeId: string
    oldTitle: string
    oldGrade: number | null
    oldLocation: string
  },
  locale: Locale = 'de',
): string {
  const labels = TEXTS[locale].labels
  const position = [person.oldNodeId, person.oldTitle.trim() || labels.untitled].filter(Boolean).join(' ')
  return `${position}, ${formatGrade(person.oldGrade, locale)}, ${person.oldLocation || labels.noLocation}`
}

export function managerLabel(managerId: string | null, index: NodeIndex, locale: Locale = 'de'): string {
  if (managerId === null) return TEXTS[locale].labels.noManager
  const manager = index.get(managerId)
  return manager ? nodeLabel(manager, locale) : managerId
}

export function formatLocation(code: string, locale: Locale = 'de'): string {
  const labels = TEXTS[locale].labels
  if (!code) return labels.notSpecified
  const names: Readonly<Record<string, string>> = labels.locations
  const label = Object.hasOwn(names, code) ? names[code] : undefined
  return label ? `${label} (${code})` : code
}

export function formatGrade(grade: number | null, locale: Locale = 'de'): string {
  const labels = TEXTS[locale].labels
  return grade === null ? labels.ungraded : labels.grade(grade)
}

export function shortGrade(grade: number | null, locale: Locale = 'de'): string {
  const labels = TEXTS[locale].labels
  return grade === null ? labels.shortUngraded : labels.shortGrade(grade)
}

/** Bestimmt bei mehreren Prüfpunkten einer Stelle, welcher die Kachelfarbe vorgibt (Oberfläche und PowerPoint-Export). */
export const TILE_PRIORITY: readonly FindingKind[] = [
  'NEUE_STELLE_93',
  'ZUGANG_99',
  'VERSETZUNG_99',
  'HOEHERGRUPPIERUNG',
  'RUECKGRUPPIERUNG',
  'EINGRUPPIERUNG',
  'FREMDPERSONAL_92',
  'WEGFALL',
  'STELLENAENDERUNG',
  'FUEHRUNGSSPANNE',
]

/** Prozent in der Schreibweise der Sprache; im Französischen mit geschütztem Leerzeichen vor dem Prozentzeichen. */
function formatPercentText(value: number, locale: Locale): string {
  const text = formatPercentFor(value, locale)
  return locale === 'fr' ? text.replace(' ', '\u00A0') : text
}

/** Anteil als Prozent und FTE, z. B. „40 % (0,4 FTE)“ bzw. „40% (0.4 FTE)“. */
function formatShare(fte: number, locale: Locale): string {
  return TEXTS[locale].share(formatPercentText(fte, locale), formatFteFor(fte, locale))
}

/** Besetzung einer Stelle in Worten, z. B. „Laura Hoffmann: 60 % von 100 % besetzt, 40 % offen“. */
function occupationLabel(node: EmployeeNode, locale: Locale): string {
  const t = TEXTS[locale]
  const { headcount, capacity, occupiedFte, remainingFte } = occupancyOf(node)
  if (headcount === 0) return t.states.vacant
  const occupied = formatPercentText(occupiedFte, locale)
  const total = formatPercentText(capacity, locale)
  return remainingFte > 0
    ? t.occupation.filledOpen(displayName(node), occupied, total, formatPercentText(remainingFte, locale))
    : t.occupation.filled(displayName(node), occupied, total)
}

/** Bei einer Einstellung gehört die Eingruppierung zur Maßnahme: Der Betriebsrat prüft sie mit (§ 99 Abs. 1 BetrVG). */
function arrivalRegrading(grade: number | null, locale: Locale): string {
  const t = TEXTS[locale].arrival
  return grade === null ? t.regradingMissing : t.regrading(formatGrade(grade, locale))
}

/** Satzzeichen am Ende eines Hinweises, auch vor schließenden Anführungszeichen oder Klammern („… laut TOM.“). */
const SENTENCE_END = /[.!?…:;]["'“”‘’«»)\]]*$/

/**
 * Bewertung einer Person im Pool; ein Hinweis zum Grund (z. B. aus der TOM-Planung) steht vorn. Er bildet einen eigenen
 * Satz: Fehlt ihm das Satzzeichen, liefe er sonst ohne Trennung in die Bewertung hinein.
 */
function poolAssessment(finding: PoolFinding, locale: Locale): string {
  const t = TEXTS[locale].pool
  const base = finding.transfer ? t.transferAssessment : finding.isInternal ? t.assessment : t.externalAssessment
  const text = finding.objected613a && !finding.transfer ? `${t.objectionAssessment} ${base}` : base
  const note = finding.note?.trim() ?? ''
  if (note === '') return text
  return SENTENCE_END.test(note) ? `${note} ${text}` : `${note}. ${text}`
}

/**
 * Stand der Person in Pool 2 für den Zustand „nach der Planung“: Stand des Übergangs (sofern nicht offen), Zugang der
 * Unterrichtung mit dem Ende der Widerspruchsfrist (§ 613a Abs. 5, 6 BGB) und Zielstelle.
 */
function transferDetails(finding: PoolFinding, locale: Locale): string {
  const t = TEXTS[locale].pool
  const consent = finding.transferConsent && finding.transferConsent !== 'pending' ? t.consent[finding.transferConsent] : ''
  const deadline = calculateObjectionDeadline(finding.transferNoticeDate)
  const notice = deadline
    ? `${t.noticeDate(formatDateFor(deadline.noticeDate, locale))}, ${t.objectionDeadline(formatDateFor(deadline.deadline, locale))}`
    : ''
  const target = finding.suggestedTargetId ? t.targetPosition(finding.suggestedTargetId) : ''
  const parts = [consent, notice, target].filter(Boolean)
  return parts.length === 0 ? '' : ` (${parts.join(', ')})`
}

/** Auslöser und bisheriger Zustand einer externen Besetzung, je nachdem, wie sie zustande kommt. */
function externalOrigin(finding: ExternalStaffFinding, locale: Locale): { reason: string; before: string } {
  const t = TEXTS[locale]
  const { previousPersonName } = finding
  switch (finding.origin) {
    case 'NEU':
      return { reason: t.external.reasonNew, before: t.states.absent }
    case 'VAKANZ_BESETZT':
      return { reason: t.external.reasonVacancyFilled, before: t.states.vacant }
    case 'EIGENPERSONAL_ERSETZT':
      return {
        reason: t.external.reasonOwnStaffReplaced(previousPersonName),
        before: t.states.filledInternally(previousPersonName),
      }
    case 'EXTERNE_ERSETZT':
      return {
        reason: t.external.reasonExternalReplaced(previousPersonName),
        before: t.states.filledExternally(previousPersonName),
      }
    case 'STATUSWECHSEL':
      return { reason: t.external.reasonStatusChange, before: t.external.beforeStatusChange }
  }
}

/** Person, für die ein Befund bei einer Stelle mit mehreren Personen (n:1) gilt; sonst leer. */
export function findingPerson(finding: DiffFinding): string {
  switch (finding.kind) {
    case 'VERSETZUNG_99':
    case 'HOEHERGRUPPIERUNG':
    case 'RUECKGRUPPIERUNG':
    case 'EINGRUPPIERUNG':
    case 'STELLENAENDERUNG':
      return finding.personName ?? ''
    case 'ZUGANG_99':
      // Bei mehreren Personen auf der Stelle nennt `personIsInternal`, dass die Zugehende gemeint ist.
      return finding.personIsInternal === undefined ? '' : finding.personName
    default:
      return ''
  }
}

/**
 * @param oldById Stellen des IST-Zustands
 * @param newById Stellen des SOLL-Zustands
 * @param locale Sprache der Texte; die Beschlussvorlage nutzt immer Deutsch (Standard)
 */
export function describeFinding(
  finding: DiffFinding,
  oldById: NodeIndex,
  newById: NodeIndex,
  locale: Locale = 'de',
): FindingText {
  const kindText = describeKind(finding, oldById, newById, locale)
  const text = finding.executive ? asExecutive(finding, kindText, locale) : kindText
  const person = finding.kind === 'ZUGANG_99' ? '' : findingPerson(finding)
  if (!person) return text
  const { withPerson } = TEXTS[locale]
  return { ...text, badge: withPerson(person, text.badge), reason: withPerson(person, text.reason) }
}

/**
 * Leitende Angestellte (§ 5 Abs. 3 BetrVG): Statt der Zustimmung nach § 99 BetrVG gilt die Mitteilung nach § 105 BetrVG; ein
 * Wegfall ist keine Verbleibsanfrage. Wechselt die Person nur auf eine andere Stelle oder geht sie über (§ 613a BGB), bleibt
 * die Einordnung des Befunds bestehen.
 */
function asExecutive(finding: DiffFinding, text: FindingText, locale: Locale): FindingText {
  const t = TEXTS[locale].executive
  const measure = t.measure(text.measure)
  switch (finding.kind) {
    case 'VERSETZUNG_99':
    case 'ZUGANG_99':
    case 'HOEHERGRUPPIERUNG':
    case 'RUECKGRUPPIERUNG':
    case 'EINGRUPPIERUNG':
      return { ...text, measure, badge: t.badge(text.measure), assessment: t.assessment }
    case 'WEGFALL':
      return finding.movedToNodeId || finding.remainsOnNodeId
        ? { ...text, measure }
        : { ...text, measure, assessment: t.departureAssessment }
    case 'VERBLEIB_POOL':
      return finding.transfer ? { ...text, measure } : { ...text, measure, assessment: t.departureAssessment }
    case 'STELLENAENDERUNG':
      return { ...text, measure, assessment: t.changeAssessment }
    default:
      return text
  }
}

function describeKind(finding: DiffFinding, oldById: NodeIndex, newById: NodeIndex, locale: Locale): FindingText {
  const t = TEXTS[locale]
  switch (finding.kind) {
    case 'VERSETZUNG_99': {
      const transfer = t.transfer
      const badge: string[] = []
      const reason: string[] = []
      const before: string[] = []
      const after: string[] = []
      const notSpecified = t.labels.notSpecified
      const oldDepartment = finding.oldDepartment || notSpecified
      const newDepartment = finding.newDepartment || notSpecified
      for (const transferReason of finding.reasons) {
        if (transferReason === 'STELLEN_WECHSEL') {
          const change = transfer.positionChange
          const from = finding.fromNodeId ? oldById.get(finding.fromNodeId) : undefined
          const to = newById.get(finding.nodeId)
          badge.push(change.badge(finding.fromNodeId ?? change.otherPosition))
          reason.push(change.reason(finding.fromNodeId ?? t.states.unknown))
          before.push(change.position(from ? nodeLabel(from, locale) : (finding.fromNodeId ?? t.states.unknown)))
          after.push(change.position(to ? nodeLabel(to, locale) : finding.nodeId))
        } else if (transferReason === 'PERSONALUNION') {
          // Die Person bleibt auf ihrer Stelle (im SOLL) und hat diese Stelle zusätzlich inne.
          const union = transfer.personalUnion
          const mainId = finding.concurrentNodeId ?? t.states.unknown
          const main = finding.concurrentNodeId ? newById.get(finding.concurrentNodeId) : undefined
          const to = newById.get(finding.nodeId)
          const mainLabel = main ? nodeLabel(main, locale) : mainId
          badge.push(union.badge(mainId))
          reason.push(union.reason(mainId))
          before.push(union.position(mainLabel))
          after.push(union.positions(mainLabel, to ? nodeLabel(to, locale) : finding.nodeId))
        } else if (transferReason === 'MANAGER_WECHSEL') {
          const change = transfer.managerChange
          badge.push(finding.newManagerId ? change.badge(finding.newManagerId) : change.badgeNone)
          reason.push(change.reason)
          before.push(change.manager(managerLabel(finding.oldManagerId, oldById, locale)))
          after.push(change.manager(managerLabel(finding.newManagerId, newById, locale)))
        } else if (transferReason === 'ABTEILUNGS_WECHSEL') {
          const change = transfer.departmentChange
          badge.push(change.badge(newDepartment))
          reason.push(change.reason(oldDepartment, newDepartment))
          before.push(change.department(oldDepartment))
          after.push(change.department(newDepartment))
        } else {
          const change = transfer.locationChange
          badge.push(change.badge(finding.newLocation || notSpecified))
          reason.push(change.reason(finding.oldLocation || notSpecified, finding.newLocation || notSpecified))
          before.push(change.location(formatLocation(finding.oldLocation, locale)))
          after.push(change.location(formatLocation(finding.newLocation, locale)))
        }
      }
      // Eine neue Person auf derselben Stelle der Führungskraft ist kein eigener Anlass, gehört aber zum Gesamtbild.
      if (finding.leaderChanged) {
        badge.push(transfer.leaderChange.badge)
        reason.push(transfer.leaderChange.reason)
        before.push(transfer.managerChange.manager(managerLabel(finding.oldManagerId, oldById, locale)))
        after.push(transfer.managerChange.manager(managerLabel(finding.newManagerId, newById, locale)))
      }
      const assessment = finding.reasons.includes('PERSONALUNION')
        ? transfer.personalUnion.assessment
        : finding.reasons.includes('STELLEN_WECHSEL')
          ? transfer.positionAssessment
          : transfer.assessment
      const notes = [
        finding.byName ? transfer.personalUnion.byName : '',
        finding.gradeUnknown ? (finding.intoLeadership ? transfer.gradingLeadership : transfer.gradingUnknown) : '',
      ].filter(Boolean)
      return {
        measure: transfer.measure,
        badge: transfer.badge(badge.join(' · ')),
        reason: reason.join(' + '),
        before: before.join(t.stateSeparator),
        after: after.join(t.stateSeparator),
        assessment: [assessment, ...notes].join(' '),
      }
    }

    case 'HOEHERGRUPPIERUNG':
    case 'RUECKGRUPPIERUNG':
    case 'EINGRUPPIERUNG': {
      const regrade = t.regrade
      // Ohne Grades auf beiden Seiten: Die Ein-/Umgruppierung beim Wechsel in eine Leitungsfunktion ist noch offen.
      if (finding.kind === 'EINGRUPPIERUNG' && finding.oldGrade === null && finding.newGrade === null) {
        const pending = regrade.pending
        return {
          measure: regrade.measures.EINGRUPPIERUNG,
          badge: pending.badge,
          reason: pending.reason,
          before: formatGrade(null, locale),
          after: pending.after,
          assessment: pending.assessment,
        }
      }
      return {
        measure: regrade.measures[finding.kind],
        badge: regrade.badge(
          regrade.badgeLabels[finding.kind],
          shortGrade(finding.oldGrade, locale),
          shortGrade(finding.newGrade, locale),
        ),
        reason: `${formatGrade(finding.oldGrade, locale)} → ${formatGrade(finding.newGrade, locale)}`,
        before: formatGrade(finding.oldGrade, locale),
        after: formatGrade(finding.newGrade, locale),
        assessment: finding.kind === 'EINGRUPPIERUNG' ? regrade.assessmentUndirected : regrade.assessmentDirected,
      }
    }

    case 'NEUE_STELLE_93': {
      const vacancy = t.vacancy
      if (finding.origin === 'NEU') {
        return {
          measure: vacancy.new.measure,
          badge: vacancy.new.badge,
          reason: vacancy.new.reason,
          before: t.states.absent,
          after: t.states.vacant,
          assessment: vacancy.assessment,
        }
      }
      if (finding.origin === 'TEILVAKANZ') {
        const partVacancy = vacancy.partVacancy
        const old = oldById.get(finding.nodeId)
        const node = newById.get(finding.nodeId)
        const share = formatShare(finding.openFte ?? 0, locale)
        return {
          measure: partVacancy.measure,
          badge: partVacancy.badge(share),
          reason: finding.previousPersonName
            ? partVacancy.reasonDeparted(share, finding.previousPersonName)
            : partVacancy.reason(share),
          before: old ? occupationLabel(old, locale) : t.states.absent,
          after: node ? occupationLabel(node, locale) : partVacancy.partlyFilled,
          assessment: partVacancy.assessment,
        }
      }
      if (finding.origin === 'FREI_GEWORDEN') {
        const freed = vacancy.freed
        return {
          measure: freed.measure,
          badge: freed.badge,
          reason: finding.movedToNodeId
            ? freed.reasonMoved(finding.previousPersonName, finding.movedToNodeId)
            : finding.remainsOnNodeId
              ? freed.reasonRemains(finding.previousPersonName, finding.remainsOnNodeId)
              : finding.personInPool
                ? freed.reasonPool(finding.previousPersonName)
                : freed.reasonEnds(finding.previousPersonName),
          before: t.states.filledBy(finding.previousPersonName),
          after: t.states.vacant,
          assessment: vacancy.assessment,
        }
      }
      return {
        measure: vacancy.changed.measure,
        badge: vacancy.changed.badge,
        reason: vacancy.changed.reason,
        before: t.states.vacant,
        after: vacancy.changed.after,
        assessment: vacancy.assessment,
      }
    }

    case 'FUEHRUNGSSPANNE': {
      const span = t.span
      return {
        measure: span.measure,
        badge: span.badge(finding.directReports),
        reason: span.reason(MAX_DIRECT_REPORTS),
        before: finding.previousDirectReports === null ? span.positionAbsent : span.reports(finding.previousDirectReports),
        after: span.reports(finding.directReports),
        assessment: span.assessment(MAX_DIRECT_REPORTS),
      }
    }

    case 'ZUGANG_99': {
      const arrival = t.arrival
      const node = newById.get(finding.nodeId)
      const external = (finding.personIsInternal ?? node?.isInternal) === false
      const person = finding.personName
      const shared = finding.sharedWith
      const previous = [shared, finding.previousPersonName].filter(Boolean).join(' / ')
      const state = finding.isNewPosition
        ? arrival.stateNewPosition
        : shared
          ? arrival.stateAdditional
          : arrival.stateNewlyFilled
      // Die vorgesehene Eingruppierung steht in der Tabelle der Vorlage, denn sie ist Teil der Zustimmung.
      const grade = node && !external ? ` (${formatGrade(node.grade, locale)})` : ''
      const notice = external
        ? [arrival.externalNotice]
        : node
          ? [arrival.notice, arrivalRegrading(node.grade, locale)]
          : [arrival.notice]
      return {
        measure: arrival.measure,
        badge: (external ? arrival.badgeExternal : arrival.badgeGrading)(state),
        reason: finding.isNewPosition
          ? arrival.reasonNewPosition
          : shared
            ? arrival.reasonShared(shared)
            : finding.previousPersonName
              ? arrival.reasonReplaced(finding.previousPersonName)
              : arrival.reasonVacant,
        before: finding.isNewPosition ? t.states.absent : previous ? t.states.filledBy(previous) : t.states.vacant,
        after: `${t.states.filledBy(person)}${grade}${shared ? arrival.stays(shared) : ''}`,
        assessment: [...notice, arrival.posting].join(' '),
      }
    }

    case 'FREMDPERSONAL_92': {
      const external = t.external
      const statusChange = finding.origin === 'STATUSWECHSEL'
      const replacesEmployee = finding.origin === 'EIGENPERSONAL_ERSETZT' || statusChange
      return {
        measure: external.measure,
        badge: statusChange ? external.badgeStatusChange : external.badge,
        ...externalOrigin(finding, locale),
        after: statusChange ? external.afterStatusChange : t.states.filledExternally(finding.personName),
        assessment: replacesEmployee ? `${external.assessment} ${external.replacementNote}` : external.assessment,
      }
    }

    case 'WEGFALL': {
      const departure = t.departure
      if (finding.remainsOnNodeId) {
        // Ende einer Personalunion: Die Person gibt diese Stelle ab und bleibt auf einer anderen.
        const union = departure.unionEnds
        return {
          measure: finding.positionRemoved ? departure.measurePosition : departure.measureAssignment,
          badge: union.badge(finding.remainsOnNodeId),
          reason: union.reason(finding.remainsOnNodeId),
          before: t.states.filledBy(finding.personName),
          after: finding.positionRemoved ? t.states.gone : t.states.leftPosition,
          assessment: finding.byName ? `${union.assessment} ${union.byName}` : union.assessment,
        }
      }
      if (finding.movedToNodeId) {
        return {
          measure: departure.measurePosition,
          badge: departure.movedBadge(finding.movedToNodeId),
          reason: departure.movedReason(finding.movedToNodeId),
          before: finding.personName ? t.states.filledBy(finding.personName) : t.states.vacant,
          after: departure.movedAfter(finding.movedToNodeId),
          assessment: departure.movedAssessment,
        }
      }
      if (finding.personInPool) {
        const removed = finding.positionRemoved
        return {
          measure: removed ? departure.measurePosition : departure.measureAssignment,
          badge: removed ? departure.removedPoolBadge : departure.assignmentPoolBadge(finding.personName),
          reason: removed ? departure.removedPoolReason : departure.assignmentPoolReason,
          before: t.states.filledBy(finding.personName),
          after: removed ? t.states.gone : t.states.leftPosition,
          assessment: departure.poolAssessment,
        }
      }
      const inquiry = isStaffReduction(finding, oldById)
      const badge = finding.positionRemoved ? departure.removedBadge : departure.assignmentBadge(finding.personName)
      return {
        measure: finding.positionRemoved ? departure.measurePosition : departure.measureAssignment,
        badge: inquiry ? departure.withInquiry(badge) : badge,
        reason: finding.positionRemoved ? departure.removedReason : departure.assignmentReason,
        before: finding.personName ? t.states.filledBy(finding.personName) : t.states.vacant,
        after: finding.positionRemoved ? t.states.gone : t.states.leftPosition,
        assessment: inquiry
          ? departure.inquiryAssessment
          : finding.personName
            ? departure.externalAssessment
            : departure.vacantAssessment,
      }
    }

    case 'STELLENAENDERUNG': {
      const change = t.change
      const titleChanged = finding.oldTitle !== finding.newTitle
      const statusChanged = finding.oldIsInternal !== finding.newIsInternal
      const { oldFte, newFte } = finding
      const fteChanged = oldFte !== undefined && newFte !== undefined
      const leaderChanged = finding.leaderChanged === true
      // Die Stelle der Führungskraft ist dieselbe; vorher und nachher steht dort eine andere Person.
      const managerId = newById.get(finding.nodeId)?.managerId ?? oldById.get(finding.nodeId)?.managerId ?? null
      const statusLabel = (isInternal: boolean) => (isInternal ? change.status.internal : change.status.external)
      const join = (title: string, status: string, fte: string, leader: string, separator: string) =>
        [titleChanged ? title : '', statusChanged ? status : '', fteChanged ? fte : '', leaderChanged ? leader : '']
          .filter(Boolean)
          .join(separator)
      const only = (aspect: boolean) =>
        aspect && [titleChanged, statusChanged, fteChanged, leaderChanged].filter(Boolean).length === 1
      return {
        measure: only(fteChanged) ? change.measureShare : only(leaderChanged) ? change.measureLeader : change.measure,
        badge: join(
          change.badgeRole,
          change.badgeStatus(statusLabel(finding.oldIsInternal), statusLabel(finding.newIsInternal)),
          change.badgeWorkingTime(formatPercentText(oldFte ?? 1, locale), formatPercentText(newFte ?? 1, locale)),
          change.badgeLeader,
          ' · ',
        ),
        reason: join(change.reasonRole, change.reasonStatus, change.reasonWorkingTime, change.reasonLeader, ' + '),
        before: join(
          change.role(finding.oldTitle || t.labels.untitled),
          change.statusState(statusLabel(finding.oldIsInternal)),
          change.workingTime(formatShare(oldFte ?? 1, locale)),
          change.leader(managerLabel(managerId, oldById, locale)),
          t.stateSeparator,
        ),
        after: join(
          change.role(finding.newTitle || t.labels.untitled),
          change.statusState(statusLabel(finding.newIsInternal)),
          change.workingTime(formatShare(newFte ?? 1, locale)),
          change.leader(managerLabel(managerId, newById, locale)),
          t.stateSeparator,
        ),
        assessment: join(
          change.assessmentRole,
          change.assessmentStatus,
          change.assessmentWorkingTime,
          change.assessmentLeader,
          ' ',
        ),
      }
    }

    case 'VERBLEIB_POOL': {
      const pool = t.pool
      const objected = finding.objected613a === true && !finding.transfer
      return {
        measure: pool.measure,
        badge: finding.transfer ? pool.badgeTransfer : objected ? pool.badgeObjection : pool.badge,
        reason: finding.transfer ? pool.reasonTransfer : objected ? pool.reasonObjection : pool.reason,
        before: pool.before(
          formerPositionLabel(
            {
              oldNodeId: finding.nodeId,
              oldTitle: finding.oldTitle,
              oldGrade: finding.oldGrade,
              oldLocation: finding.oldLocation,
            },
            locale,
          ),
        ),
        after: finding.transfer
          ? `${pool.afterTransfer}${transferDetails(finding, locale)}`
          : objected
            ? pool.afterObjection
            : pool.after,
        assessment: poolAssessment(finding, locale),
      }
    }
  }
}

export interface OccupationSummary {
  /** Die Stelle im neuen SOLL, die jetzt besetzt ist: vakant oder mit freier Kapazität (Teilvakanz) */
  target: EmployeeNode
  /** Bisherige Stelle der Person */
  previousId: string
  /** true: die bisherige Stelle bleibt als Vakanz bestehen; false: sie entfällt */
  backfill: boolean
  /** Prüfpunkte des neuen SOLL gegenüber dem IST */
  findings: readonly DiffFinding[]
  /** Die wechselnde Person, wenn sich auf der Zielstelle mehrere Personen die Stelle teilen; sonst die Person der Stelle */
  person?: string
  /**
   * Personen, die auf der bisherigen Stelle bleiben (geteilte Stelle, n:1): Die Stelle bleibt dann mit ihnen besetzt, und
   * der frei gewordene Anteil ist eine Teilvakanz. Leer bzw. fehlend, wenn die Person die Stelle allein innehatte.
   */
  stays?: string
  /** Sprache der Rückmeldung; Standard Deutsch */
  locale?: Locale
}

/** Maßnahmen, die ein Besetzen an der Zielstelle auslöst, z. B. „§ 99 Versetzung, Höhergruppierung G9 → G11 erkannt“. */
function describeMeasures(findings: readonly DiffFinding[], nodeId: string, locale: Locale): string {
  const t = TEXTS[locale].toast
  const measures: string[] = []
  for (const finding of findings) {
    // Leitende Angestellte (§ 5 Abs. 3 BetrVG): keine zustimmungspflichtige Maßnahme, sondern Mitteilung nach § 105 BetrVG.
    if (finding.nodeId !== nodeId || finding.executive) continue
    switch (finding.kind) {
      case 'VERSETZUNG_99':
      case 'ZUGANG_99':
        measures.push(t.measures[finding.kind])
        break
      case 'HOEHERGRUPPIERUNG':
      case 'RUECKGRUPPIERUNG':
      case 'EINGRUPPIERUNG':
        measures.push(
          `${t.measures[finding.kind]} ${shortGrade(finding.oldGrade, locale)} → ${shortGrade(finding.newGrade, locale)}`,
        )
        break
    }
  }
  return measures.length > 0 ? t.found(measures.join(', ')) : t.none
}

/**
 * Rückmeldung nach dem Besetzen einer Vakanz, z. B. „P012 mit Emil Probe [b10003] besetzt (§ 99 Versetzung,
 * Höhergruppierung G9 → G11 erkannt). P005 wird zur Nachbesetzung vakant (Ausschreibung § 93 prüfen).“
 */
export function describeOccupation({
  target,
  previousId,
  backfill,
  findings,
  person,
  stays,
  locale = 'de',
}: OccupationSummary): string {
  const t = TEXTS[locale].toast
  const previous = stays
    ? t.partVacancy(previousId, stays)
    : backfill
      ? t.occupation.backfill(previousId)
      : t.positionRemoved(previousId)
  const filled = t.occupation.filled(target.id, person ?? personLabel(target), describeMeasures(findings, target.id, locale))
  return `${filled} ${previous}`
}

export interface PoolAssignmentSummary {
  /** Die Stelle im neuen SOLL, die jetzt besetzt ist: vakant oder mit freier Kapazität (Teilvakanz) */
  target: EmployeeNode
  /** Prüfpunkte des neuen SOLL gegenüber dem IST */
  findings: readonly DiffFinding[]
  /** Personen, die danach noch im Mitarbeiter-Pool liegen */
  remaining: number
  /** Die Person aus dem Pool, wenn sich auf der Zielstelle mehrere Personen die Stelle teilen; sonst die Person der Stelle */
  person?: string
  /** Sprache der Rückmeldung; Standard Deutsch */
  locale?: Locale
}

/**
 * Rückmeldung nach dem Besetzen einer Vakanz mit einer Person aus dem Pool, z. B. „P012 mit Emil Probe [b10003] aus dem
 * Pool besetzt (§ 99 Versetzung, Höhergruppierung G9 → G11 erkannt). Im Mitarbeiter-Pool liegt noch 1 Person.“
 */
export function describePoolAssignment({
  target,
  findings,
  remaining,
  person,
  locale = 'de',
}: PoolAssignmentSummary): string {
  const t = TEXTS[locale].toast.poolAssignment
  const rest = remaining === 0 ? t.empty : t.remaining(remaining)
  const filled = t.filled(target.id, person ?? personLabel(target), describeMeasures(findings, target.id, locale))
  return `${filled} ${rest}`
}

/**
 * Rückmeldung nach dem Entfernen einer besetzten Stelle im SOLL, siehe `ReleaseMode`. Bleiben nach dem Lösen einer
 * einzelnen Person andere auf der geteilten Stelle (`stays`), bleibt die Stelle bestehen und ein Anteil ist frei.
 * Mit `transfer` kommt die Person in Pool 2 (Übergang § 613a BGB) statt in den Mitarbeiter-Pool (Pool 1); mit `acquirer`
 * (Käufer-Niederlassung im Aufbau) in den Pool „Übergang ohne Stelle“.
 */
export function describeRelease(
  mode: ReleaseMode,
  positionId: string,
  person: string,
  stays?: string,
  transfer = false,
  locale: Locale = 'de',
  acquirer = false,
): string {
  const toast = TEXTS[locale].toast
  const t = toast.release
  const lies = t.personLies(person, acquirer ? t.inAcquirerPool : transfer ? t.inPool2 : t.inPool1)
  if (stays && mode !== 'DISSOLVE') {
    const note = toast.partVacancy(positionId, stays)
    return mode === 'VACATE' ? `${lies} ${note}` : `${t.personRemoved(person)} ${note}`
  }
  switch (mode) {
    case 'VACATE':
      return `${t.vacated(positionId)} ${lies}`
    case 'DISSOLVE':
      return `${toast.positionRemoved(positionId)} ${lies}`
    case 'REMOVE':
      return t.removed(positionId, person)
  }
}

/** Rückmeldung nach dem Verschieben einer Person zwischen Pool 1 und Pool 2 (ohne Widerspruch). */
export function describePoolMove(person: string, toTransferPool: boolean, locale: Locale = 'de'): string {
  const t = TEXTS[locale].toast.poolMove
  return toTransferPool ? t.toPool2(person) : t.toPool1(person)
}

/**
 * Rückmeldung nach einem Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB): Die Person wechselt von Pool 2 nach Pool 1.
 * `inquiries` sind die Verbleibsanfragen im Zuständigkeitsbereich nach dem Wechsel, `continued` der Prüfhinweis zur
 * Weiterbeschäftigung (falls vorhanden).
 */
export function describeObjection(
  person: string,
  inquiries: number,
  threshold: number,
  continued?: string,
  locale: Locale = 'de',
): string {
  const text = TEXTS[locale].toast.objection(person, inquiries, threshold)
  return continued ? `${text} ${continued}` : text
}

export interface SuggestionSummary {
  /** Die Stelle im SOLL, die jetzt besetzt ist */
  target: EmployeeNode
  /** Prüfpunkte des neuen SOLL gegenüber dem IST */
  findings: readonly DiffFinding[]
  /** Die übernommene Person */
  person: string
  /** Pool, aus dem die Person entfernt wurde: 1, 2 oder `null`, wenn sie in keinem Pool lag */
  fromPool: 1 | 2 | null
  /** Sprache der Rückmeldung; Standard Deutsch */
  locale?: Locale
}

/** Rückmeldung nach dem Übernehmen eines Besetzungsvorschlags (§ 613a-Zuordnung). */
export function describeSuggestionAccepted({
  target,
  findings,
  person,
  fromPool,
  locale = 'de',
}: SuggestionSummary): string {
  const t = TEXTS[locale].toast.suggestion
  const text = t.accepted(target.id, person, describeMeasures(findings, target.id, locale))
  return fromPool === null ? text : `${text} ${t.removedFromPool(person, fromPool)}`
}

/** Was die Käufer-Niederlassung nach einem Widerspruch nicht mehr führt, siehe `Withdrawal` in pool.ts. */
type WithdrawalSummary = Pick<Withdrawal, 'vacated' | 'proposals' | 'pooled'>

/**
 * Bereinigung der Käufer-Niederlassung nach einem Widerspruch (§ 613a Abs. 6 BGB), z. B. „Käufer-Niederlassung bereinigt: B030
 * wieder vakant (Ausschreibung § 93 prüfen), Person aus dem Pool entfernt.“; leer, wenn sie die Person nicht führte.
 */
export function describeBuyerCleanup(withdrawal: WithdrawalSummary | null, locale: Locale = 'de'): string {
  if (withdrawal === null) return ''
  const t = TEXTS[locale].toast.transfer
  const parts = [
    withdrawal.vacated.length > 0 ? t.vacated(withdrawal.vacated.join(', ')) : '',
    withdrawal.proposals.length > 0 ? t.proposals(withdrawal.proposals.join(', ')) : '',
    withdrawal.pooled ? t.pooled : '',
  ].filter(Boolean)
  return parts.length === 0 ? '' : t.cleanup(parts.join(', '))
}

/**
 * Rückmeldung nach einem Widerspruch, der bei der Käufer-Niederlassung bekannt wird: wie er bei der Bank SE erfasst ist
 * (`outcome`), was mit der gelösten Stelle geschieht (`release`: vakant bzw. gestrichen) und was die Käufer-Niederlassung sonst
 * nicht mehr führt.
 */
export function describeBuyerObjection(
  person: string,
  outcome: ObjectionOutcome,
  release: { nodeId: string; mode: 'VACATE' | 'DISSOLVE' } | null,
  withdrawal: WithdrawalSummary | null,
  locale: Locale = 'de',
): string {
  const toast = TEXTS[locale].toast
  const position =
    release === null
      ? ''
      : release.mode === 'VACATE'
        ? toast.release.vacated(release.nodeId)
        : toast.positionRemoved(release.nodeId)
  return [toast.transfer[outcome](person), position, describeBuyerCleanup(withdrawal, locale)].filter(Boolean).join(' ')
}

/** Meldung, wenn eine Person mit Widerspruch (§ 613a Abs. 6 BGB) bei der Käufer-Niederlassung eine Stelle besetzen soll. */
export function describeTransferBlocked(person: string, locale: Locale = 'de'): string {
  return TEXTS[locale].toast.transfer.blocked(person)
}
