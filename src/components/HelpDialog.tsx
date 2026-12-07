import { useEffect, useId, useRef } from 'react'
import { BookOpen, ExternalLink, Keyboard, ListOrdered, Palette, Presentation } from 'lucide-react'
import type { FindingKind } from '../types.ts'
import { FINDING_STYLES, OUTSIDE_BADGE } from './findingStyles.ts'
import { BUTTON_PRIMARY, TAG } from './ui.ts'
import { VersionBadge } from './VersionBadge.tsx'

interface HelpDialogProps {
  onClose: () => void
}

/** Eine Zeile der Farblegende: Farbmarke mit Namen und Bedeutung. Die Farben stammen aus `FINDING_STYLES`, wie die Kacheln. */
interface LegendEntry {
  /** Klassen der Farbmarke */
  chip: string
  color: string
  text: string
}

const badge = (kind: FindingKind) => FINDING_STYLES[kind].badge

/** Die fünf Hauptfarben, nach denen man im Organigramm zuerst schaut. */
const MAIN_LEGEND: readonly LegendEntry[] = [
  {
    chip: badge('VERSETZUNG_99'),
    color: 'Gelb',
    text: 'Versetzung (§ 99 BetrVG): Wechsel von Stelle, Führungskraft, Abteilung oder Standort.',
  },
  {
    chip: badge('NEUE_STELLE_93'),
    color: 'Grün',
    text: 'Neue oder unbesetzte Stelle (Ausschreibung nach § 93 BetrVG prüfen) sowie Zugang bzw. Einstellung (§ 99 BetrVG).',
  },
  {
    chip: badge('HOEHERGRUPPIERUNG'),
    color: 'Lila',
    text: 'Höhergruppierung (§ 99 BetrVG). Violett steht für sonstige Ein- und Umgruppierungen, Rosé für eine Rückgruppierung.',
  },
  {
    chip: badge('WEGFALL'),
    color: 'Rot',
    text: 'Wegfall einer Stelle oder bisherigen Besetzung. Der rote Warnkasten über dem Organigramm meldet einen Konflikt mit der Regelungsabrede (OBS).',
  },
  {
    chip: 'bg-blue-100 text-blue-900 ring-blue-400/70',
    color: 'Blau',
    text: 'Das blaue Buch-Symbol an einer Kachel ist ein Hinweis der Bank-Governance (Kompetenzordnung); er blockiert nichts.',
  },
]

/** Weitere Kennzeichnungen. */
const MORE_LEGEND: readonly LegendEntry[] = [
  { chip: badge('FUEHRUNGSSPANNE'), color: 'Orange', text: 'Führungsspanne über 8 direkte Mitarbeitende.' },
  { chip: badge('FREMDPERSONAL_92'), color: 'Petrol', text: 'Fremdpersonal (§ 92 BetrVG): externe Besetzung.' },
  { chip: badge('STELLENAENDERUNG'), color: 'Himmelblau', text: 'Stelle geändert: Bezeichnung, intern/extern oder Arbeitszeitanteil.' },
  { chip: badge('VERBLEIB_POOL'), color: 'Bernstein', text: 'Person ohne Stelle in Pool 1: Verbleib ungeklärt, zählt als Verbleibsanfrage (§ 111 BetrVG).' },
  { chip: 'bg-indigo-50 text-indigo-900 ring-indigo-300', color: 'Indigo', text: 'Pool 2: Übergang zum neuen Arbeitgeber (§ 613a BGB); kein Personalabbau.' },
  { chip: OUTSIDE_BADGE, color: 'Grau', text: 'Änderung außerhalb der BR-Zuständigkeit (nur zur Information); die Kachel ist gestrichelt.' },
]

const SHORTCUTS: readonly { keys: string; action: string }[] = [
  { keys: 'Strg + Z', action: 'Letzte Änderung rückgängig machen' },
  { keys: 'Strg + Y oder Strg + Umschalt + Z', action: 'Rückgängig gemachte Änderung wiederholen' },
  { keys: 'Strg + F', action: 'Suche über den Bäumen (im Reiter „Organigramm“)' },
  { keys: 'Esc', action: 'Menü oder Dialog schließen' },
]

const STEPS: readonly { title: string; text: string }[] = [
  {
    title: 'IST erfassen',
    text: 'Stellen per Schnelleingabe, CSV oder aus Excel einfügen – oder eine leere Organisation beginnen und im IST-Baum Kacheln anlegen. Personalnummern ordnen Personen eindeutig zu; mehrere Personen auf einer Stelle (Teilzeit, Job-Sharing) erfasst „Stelle bearbeiten“.',
  },
  {
    title: 'SOLL planen',
    text: 'Im SOLL-Baum Kacheln per Drag & Drop umhängen, Grades ändern und Stellen ergänzen; wer keine Stelle mehr hat, kommt in Pool 1 (Verbleib ungeklärt) oder Pool 2 (Übergang § 613a). Größere Vorhaben plant der Reiter „TOM-Designer“ nach Funktionsblöcken in FTE. Die Prüfpunkte erscheinen sofort.',
  },
  {
    title: 'Prüfen, beschließen und weitergeben',
    text: 'Bei den zustimmungspflichtigen Maßnahmen die Frist (§ 99 Abs. 3 BetrVG) im Blick behalten und die Beschlüsse erfassen. Dann Druckvorschau / PDF, Word, Outlook oder CSV, das Organigramm als PowerPoint; als Markdown (.md) oder XML sichern, um in der Folgesitzung weiterzuarbeiten.',
  },
]

/** Kurzanleitung in drei Schritten, Farblegende der Kacheln und Tastenkürzel; öffnet über das Hilfe-Symbol der Kopfzeile. */
export function HelpDialog({ onClose }: HelpDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const legend = (entries: readonly LegendEntry[]) => (
    <ul className="space-y-1.5">
      {entries.map(({ chip, color, text }) => (
        <li key={color} className="flex items-start gap-2 text-sm text-slate-700">
          <span className={`${TAG} mt-0.5 w-24 shrink-0 justify-center ${chip}`}>{color}</span>
          <span>{text}</span>
        </li>
      ))}
    </ul>
  )

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={`${id}-heading`}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(44rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 open:flex"
    >
      <h2 id={`${id}-heading`} className="shrink-0 border-b border-slate-200 px-5 py-3 text-base font-bold">
        Kurzanleitung & Farblegende
      </h2>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <section aria-labelledby={`${id}-steps`}>
          <h3 id={`${id}-steps`} className="flex items-center gap-1.5 text-sm font-bold">
            <ListOrdered size={15} className="text-blue-800" aria-hidden />
            In drei Schritten zur Beschlussvorlage
          </h3>
          <ol className="mt-2 space-y-2 text-sm text-slate-700">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-2.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-blue-900 text-xs font-bold text-white" aria-hidden>
                  {index + 1}
                </span>
                <span>
                  <strong>{step.title}:</strong> {step.text}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby={`${id}-colors`}>
          <h3 id={`${id}-colors`} className="flex items-center gap-1.5 text-sm font-bold">
            <Palette size={15} className="text-blue-800" aria-hidden />
            Farben im Organigramm
          </h3>
          <div className="mt-2 space-y-3">
            {legend(MAIN_LEGEND)}
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-semibold text-blue-900 [&::-webkit-details-marker]:hidden">
                <BookOpen size={13} aria-hidden />
                Weitere Kennzeichnungen anzeigen
              </summary>
              <div className="mt-2">{legend(MORE_LEGEND)}</div>
            </details>
          </div>
        </section>

        <section aria-labelledby={`${id}-keys`}>
          <h3 id={`${id}-keys`} className="flex items-center gap-1.5 text-sm font-bold">
            <Keyboard size={15} className="text-blue-800" aria-hidden />
            Tastenkürzel
          </h3>
          <dl className="mt-2 grid gap-x-4 gap-y-1.5 text-sm text-slate-700 sm:grid-cols-[auto_1fr]">
            {SHORTCUTS.map(({ keys, action }) => (
              <div key={keys} className="contents">
                <dt>
                  <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-xs text-slate-800">{keys}</kbd>
                </dt>
                <dd>{action}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-1.5 text-xs text-slate-500">In Eingabefeldern und bei geöffnetem Dialog gelten die Kürzel für den Text bzw. gar nicht.</p>
        </section>

        <section aria-labelledby={`${id}-pptx`}>
          <h3 id={`${id}-pptx`} className="flex items-center gap-1.5 text-sm font-bold">
            <Presentation size={15} className="text-blue-800" aria-hidden />
            PowerPoint im Firmendesign
          </h3>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
            <li>
              <strong>Design laden:</strong> „Export / Weitergeben“ → „PowerPoint-Design aus Vorlage laden …“ liest Schrift, Farben und den
              freien Bereich einer lokalen Vorlage (.potx, .pptx). Die Vorlage wird nur im Browser gelesen; Logo, Texte und Eigenschaften
              der Vorlage bleiben unberührt, die Signalfarben der Prüfpunkte in jedem Design gleich.
            </li>
            <li>
              <strong>Logo und Master der Vorlage:</strong> In PowerPoint eine neue Präsentation aus der Firmenvorlage beginnen, dann
              Start → Neue Folie → „Folien wiederverwenden …“, die exportierte Datei wählen und „Quellformatierung beibehalten“
              ausgeschaltet lassen. Die Folien übernehmen dann Master, Logo und Fußzeile der Vorlage. Danach über Start → Layout das
              Layout zuweisen, das der Dialog nennt: Nur für dieses ist der freie Bereich berechnet.
            </li>
          </ul>
        </section>

        <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200 ring-inset">
          Alle Daten bleiben im Browser auf diesem Rechner; es werden keine Daten an einen Server übertragen. Die ausführliche
          Dokumentation steht in der{' '}
          <a
            href="https://github.com/mariokobolla/BR-OrgAnalyzer#readme"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-semibold text-blue-800 underline underline-offset-2"
          >
            README des Projekts
            <ExternalLink size={11} aria-hidden />
          </a>
          .
        </p>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          Version
          <VersionBadge />
        </div>
        <button type="button" className={BUTTON_PRIMARY} onClick={() => dialogRef.current?.close()}>
          Schließen
        </button>
      </div>
    </dialog>
  )
}
