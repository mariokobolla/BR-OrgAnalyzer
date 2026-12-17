import type { FindingKind, MeetingMeta, TomSummary } from '../types.ts'
import {
  BR_LOCATIONS,
  MAX_DIRECT_REPORTS,
  STAFF_REDUCTION_THRESHOLD,
  countStaffReduction,
  isConsentFinding,
  type ContinuedEmployment,
} from './betrvg.ts'
import { sumFte } from './fte.ts'
import { countSeverities } from './governanceCheck.ts'
import { ISO_DATE, type LabeledValue, type MeetingDocument, type TomRow } from './meetingDocument.ts'
import { capabilityHeads } from './tom.ts'
import { tsaFteOf } from './tsa.ts'
import { formatDateFor, formatFteFor } from '../i18n/format.ts'
import type { Locale } from '../i18n/locale.ts'
import { slideTextsFor } from '../i18n/pptx/index.ts'

/**
 * Inhalt von Management Summary, TOM-Bilanz und Hinweisen der Folien in der Sprache der Datei. Die Beschlussvorlage bleibt
 * immer deutsch (`meetingDocument.ts`); die Folien bekommen hier dieselben Kennzahlen mit den Texten der Sprache. Für Deutsch
 * ergibt das Zeichen für Zeichen die Zeilen der Vorlage (Verweise auf Abschnitte der Vorlage mit „siehe Beschlussvorlage,
 * Abschnitt N“); die Tests vergleichen beide Wege.
 *
 * Enthält das TOM für das TSA gebundene Kapazität (`tsaFte`), kommt sie als eigener Teil hinzu, damit die Zahlen aufgehen
 * (IST = Verbleib + TSA + Übergang + Abbau): in der Zeile der Management Summary, als Spalte der TOM-Tabelle und im Hinweis, der
 * sie zum Verbleib in der Bank SE zählt. Ohne TSA bleibt alles unverändert.
 */

/** Titel der Folien, wenn die Sitzungsdaten keinen nennen. */
export function subjectFor(meta: MeetingMeta, locale: Locale): string {
  return meta.title || slideTextsFor(locale).document.untitled
}

/** Tagesordnungspunkt mit Vorsatz („TOP 4.1“, „Agenda item 4.1“), sofern die Angabe nicht schon so beginnt; leer ohne Angabe. */
export function agendaLabelFor(meta: MeetingMeta, locale: Locale): string {
  const text = slideTextsFor(locale).meta
  const item = meta.agendaItem.replace(/\s+/g, ' ').trim()
  return item === '' || text.agendaStart.test(item) ? item : `${text.agendaPrefix} ${item}`
}

/** Zeile unter dem Titel der ersten Folie: Fachbereich, Sitzung, Tagesordnungspunkt, Übergangsmandat. */
export function metaLine(meta: MeetingMeta, locale: Locale): string {
  const text = slideTextsFor(locale).meta
  return [
    meta.division && text.division(meta.division),
    ISO_DATE.test(meta.meetingDate) && text.meeting(formatDateFor(meta.meetingDate, locale)),
    agendaLabelFor(meta, locale),
    meta.transitionMandate && text.transitionMandate,
  ]
    .filter(Boolean)
    .join(' · ')
}

// ---------------------------------------------------------------------------------------------------------------------
// Management Summary

/** Zeilen der Management Summary: Kennzahlen aus dem Dokument, Texte in der Sprache der Datei. */
export function summaryRows(doc: MeetingDocument, locale: Locale): LabeledValue[] {
  const text = slideTextsFor(locale).summary
  const see = text.seeSection
  const { summary } = doc.diff

  // Zustimmungspflichtige Einzelmaßnahmen (§ 99 BetrVG) im Zuständigkeitsbereich, wie in der Beschlussvorlage; Maßnahmen
  // für leitende Angestellte sind Mitteilungen nach § 105 BetrVG und zählen nicht mit.
  const consent = doc.entries.filter(({ finding }) => finding.brRelevant && isConsentFinding(finding))
  const ofKind = (kind: FindingKind) => consent.filter(({ finding }) => finding.kind === kind).length
  const breakdown = [
    [ofKind('VERSETZUNG_99'), text.count.transfer],
    [ofKind('HOEHERGRUPPIERUNG'), text.count.higher],
    [ofKind('RUECKGRUPPIERUNG'), text.count.lower],
    [ofKind('EINGRUPPIERUNG'), text.count.regrade],
    [ofKind('ZUGANG_99'), text.count.arrival],
  ] as const
  const consentParts = breakdown.filter(([amount]) => amount > 0).map(([amount, noun]) => noun(amount))
  const amount = (value: number) => (value === 0 ? text.none : String(value))

  const poolPersons = doc.pool.length + doc.transferPool.length
  const inquiries = countStaffReduction(doc.diff.findings, doc.oldTree)
  const governance = { total: doc.governance.length, warnings: countSeverities(doc.governance).warnings }

  return [
    { label: text.labels.scope, value: text.scope(text.count.position(summary.positionsNew), summary.positionsOld) },
    {
      label: text.labels.jurisdiction,
      value: text.jurisdiction(text.count.position(summary.brRelevantNew), BR_LOCATIONS.join(', ')),
    },
    {
      label: text.labels.consent,
      value: consent.length === 0 ? text.none : text.consent(text.count.case(consent.length), consentParts.join(', ')),
    },
    { label: text.labels.vacancies, value: amount(doc.vacancies.length) },
    { label: text.labels.spans(MAX_DIRECT_REPORTS), value: amount(doc.spans.length) },
    { label: text.labels.hints, value: amount(doc.hints.length) },
    // Nur mit leitenden Angestellten: Wer keine Stelle so kennzeichnet, sieht keine zusätzliche Zeile.
    ...(doc.executive.length > 0
      ? [{ label: text.labels.executive, value: text.executive(text.count.measure(doc.executive.length), see(5)) }]
      : []),
    // Nur mit Personen im Pool: Wer den Pool nicht nutzt, sieht keine zusätzliche Zeile.
    ...(poolPersons > 0
      ? [
          {
            label: text.labels.pool,
            value: poolText(
              poolPersons,
              doc.transferPool.length,
              doc.pool.filter((hint) => hint.objection).length,
              doc.continuedEmployment,
              locale,
            ),
          },
        ]
      : []),
    {
      label: text.labels.staffReduction,
      value:
        inquiries === 0
          ? text.none
          : text.staffReduction(
              text.count.inquiry(inquiries),
              STAFF_REDUCTION_THRESHOLD,
              inquiries >= STAFF_REDUCTION_THRESHOLD ? text.staffReductionReached : text.staffReductionBelow,
            ),
    },
    // Nur mit TOM: Wer kein TOM pflegt, sieht keine zusätzliche Zeile.
    ...(doc.tom
      ? [
          {
            label: text.labels.tom,
            value: tomText(doc.tom.summary, doc.tom.istHeads, locale),
          },
        ]
      : []),
    {
      label: text.labels.governance,
      value:
        governance.total === 0
          ? text.none
          : text.governance(
              text.count.note(governance.total),
              governance.warnings > 0 ? text.governanceWarnings(text.count.warning(governance.warnings)) : '',
              see(6),
            ),
    },
    { label: text.labels.obs, value: doc.obsConflicts.length === 0 ? text.none : text.obsConflicts(doc.obsConflicts.length) },
    { label: text.labels.outside, value: amount(doc.outside.length) },
  ]
}

function poolText(
  persons: number,
  transfers: number,
  objections: number,
  continued: ContinuedEmployment | null,
  locale: Locale,
): string {
  const text = slideTextsFor(locale).summary
  const parts = [
    transfers > 0 ? text.poolTransfers(text.count.person(transfers)) : '',
    objections > 0 ? text.poolObjections(text.count.person(objections)) : '',
  ].filter(Boolean)
  const detail = parts.length > 0 ? text.poolDetail(parts.join(', ')) : ''
  const result = text.poolText(text.count.person(persons), detail, text.seeSection(5))
  if (!continued) return result
  const open = [
    continued.vacancies > 0 ? text.count.vacancy(continued.vacancies) : '',
    continued.partialVacancies ? text.count.partVacancy(continued.partialVacancies) : '',
  ]
    .filter(Boolean)
    .join(text.poolOpenJoin)
  return text.poolContinued(result, open)
}

function tomText(summary: TomSummary, istHeads: number | undefined, locale: Locale): string {
  const text = slideTextsFor(locale).summary
  const fte = (value: number) => formatFteFor(value, locale)
  const tsaFte = summary.tsaFte ?? 0
  const parts = [
    text.tomKeep(fte(summary.keepFte)),
    ...(tsaFte > 0 ? [text.tomTsa(fte(tsaFte))] : []),
    text.tomTransfer(fte(summary.transferFte)),
    text.tomCut(fte(summary.cutFte)),
    ...(summary.newFte > 0 ? [text.tomBuild(fte(summary.newFte))] : []),
  ]
  const heads = istHeads === undefined || istHeads === summary.istFte ? '' : text.tomHeads(text.count.head(istHeads))
  return text.tom(fte(summary.istFte), heads, parts.join(', '), text.seeSection(7))
}

// ---------------------------------------------------------------------------------------------------------------------
// TOM- und FTE-Bilanz

/** Hinweis zu Betriebsänderung und Sozialplan (§§ 111, 112 BetrVG) in der Sprache der Datei; `null` ohne Anlass. */
export function tomAlertFor(summary: TomSummary, locale: Locale): { title: string; detail: string } | null {
  if (!summary.socialPlanAlert) return null
  const text = slideTextsFor(locale)
  const fte = (value: number) => formatFteFor(value, locale)
  const unassigned =
    summary.differenceFte === 0
      ? ''
      : summary.differenceFte > 0
        ? text.tom.alertUnassigned(fte(summary.differenceFte))
        : text.tom.alertOverAssigned(fte(-summary.differenceFte))
  const { cutHeads = 0, transferHeads = 0 } = summary
  const headsParts = [
    cutHeads > 0 ? text.tom.headsCut(text.summary.count.person(cutHeads), fte(summary.cutFte)) : '',
    transferHeads > 0 ? text.tom.headsTransfer(text.summary.count.person(transferHeads), fte(summary.transferFte)) : '',
  ].filter(Boolean)
  // Köpfe statt FTE: Nur wenn wegen Teilzeit mehr Köpfe als FTE betroffen sind.
  const heads = summary.headsExceedFte === true ? text.tom.alertHeads(headsParts.join(text.tom.headsJoin)) : ''
  // Der Verbleib in der Bank SE umfasst auch die für das TSA gebundene Kapazität; der Zusatz nennt ihren befristeten Anteil.
  const tsaFte = summary.tsaFte ?? 0
  const keepFte = tsaFte > 0 ? sumFte([summary.keepFte, tsaFte]) : summary.keepFte
  const tsa = tsaFte > 0 ? text.tom.alertTsa(fte(tsaFte)) : ''
  const detail =
    text.tom.alertDetail(fte(summary.istFte), fte(keepFte), fte(summary.cutFte), fte(summary.transferFte)) + tsa + unassigned + heads
  return { title: text.tom.alertTitle, detail }
}

/** Eine Zeile der TOM-Bilanz auf den Folien: wie in der Beschlussvorlage, dazu die TSA-Kapazität, wenn das TOM welche enthält. */
export interface PptxTomRow extends TomRow {
  /** Für das TSA gebundene Kapazität; nur gesetzt (in allen Zeilen), wenn das TOM TSA-Kapazität enthält */
  tsaFte?: string
}

/** Abschnitt „TOM- und FTE-Bilanz“ für die Folien: Zeilen mit FTE in der Schreibweise der Sprache, Hinweis und Summenzeile. */
export interface PptxTomSection {
  rows: PptxTomRow[]
  total: PptxTomRow
  alert: { title: string; detail: string } | null
  /** Funktionsblöcke, deren Verbleib, TSA, Übergang und Abbau nicht dem IST-Volumen entsprechen */
  unbalanced: string[]
}

export function tomSection(doc: MeetingDocument, locale: Locale): PptxTomSection | null {
  const tom = doc.tom
  if (!tom) return null
  const text = slideTextsFor(locale)
  const fte = (value: number) => formatFteFor(value, locale)
  const heads = capabilityHeads(doc.oldTree, tom.capabilities)
  // Die TSA-Spalte gibt es nur, wenn das TOM TSA-Kapazität enthält; sonst bleiben Zeilen und Tabelle wie bisher.
  const tsaTotal = tom.summary.tsaFte ?? 0
  // Die Köpfe eines von Hand angelegten Funktionsblocks sind unbekannt (siehe `buildTomSection` der Beschlussvorlage).
  const istText = (value: number, count: number | undefined) =>
    count === undefined || count === value ? fte(value) : `${fte(value)}${text.summary.tomHeads(text.summary.count.head(count))}`
  return {
    rows: tom.capabilities.map((capability) => {
      const scope = [capability.department, capability.location].filter(Boolean).join(', ')
      const known = capability.sourceNodeIds.length === 0 ? undefined : heads.get(capability.id)
      return {
        name: scope === '' ? capability.name : `${capability.name} (${scope})`,
        istFte: istText(capability.istFte, known?.istHeads),
        keepFte: fte(capability.sollKeepFte),
        ...(tsaTotal > 0 ? { tsaFte: fte(tsaFteOf(capability)) } : {}),
        transferFte: fte(capability.sollTransferFte),
        cutFte: fte(capability.sollCutFte),
        newFte: fte(capability.sollNewFte),
        rationale: capability.rationale.replace(/\s*\r?\n\s*/g, ' ').trim(),
      }
    }),
    total: {
      name: text.tom.total,
      istFte: istText(tom.summary.istFte, tom.istHeads),
      keepFte: fte(tom.summary.keepFte),
      ...(tsaTotal > 0 ? { tsaFte: fte(tsaTotal) } : {}),
      transferFte: fte(tom.summary.transferFte),
      cutFte: fte(tom.summary.cutFte),
      newFte: fte(tom.summary.newFte),
      rationale: '',
    },
    alert: tomAlertFor(tom.summary, locale),
    unbalanced: tom.unbalanced,
  }
}
