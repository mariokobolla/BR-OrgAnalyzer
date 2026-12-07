import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { FileJson, LoaderCircle, Palette, ShieldCheck, TriangleAlert } from 'lucide-react'
import { downloadBlob } from '../utils/download.ts'
import { SLIDE_SIZE } from '../utils/orgLayout.ts'
import { resolveStyle } from '../utils/pptxStyle.ts'
import {
  DESIGN_FILE_NAME,
  MIN_AREA,
  designErrorMessage,
  parseDesignProfile,
  readTemplateProfile,
  serializeDesignProfile,
  withLayout,
  type PptxDesignProfile,
  type ThemeColorRole,
} from '../utils/pptxTheme.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, HINT_TEXT, INPUT, LABEL } from './ui.ts'

interface PptxDesignDialogProps {
  /** Das Design, das die PowerPoint-Exporte gerade verwenden; `null` beim Standardentwurf */
  profile: PptxDesignProfile | null
  /** Das Profil liegt gemerkt im Speicher dieses Browsers */
  remembered: boolean
  onApply: (profile: PptxDesignProfile, remember: boolean) => void
  /** Zurück zum Standardentwurf; vergisst auch ein gemerktes Profil */
  onReset: () => void
  onClose: () => void
}

/** Größere Dateien sind kein Profil: Ein Profil ist wenige Kilobyte klein. */
const MAX_PROFILE_BYTES = 1_000_000

const COLOR_LABELS: readonly [ThemeColorRole, string][] = [
  ['dk1', 'Dunkel 1'],
  ['dk2', 'Dunkel 2'],
  ['lt2', 'Hell 2'],
  ['accent1', 'Akzent 1'],
  ['accent2', 'Akzent 2'],
  ['accent3', 'Akzent 3'],
  ['accent4', 'Akzent 4'],
  ['accent5', 'Akzent 5'],
  ['accent6', 'Akzent 6'],
]

const zoll = (value: number) => value.toLocaleString('de-DE', { maximumFractionDigits: 2 })

function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <li className="flex items-center gap-1.5 text-xs text-slate-600">
      <span className="size-5 shrink-0 rounded border border-slate-300" style={{ backgroundColor: `#${color}` }} aria-hidden />
      <span>
        {label} <span className="font-mono text-slate-500">{color}</span>
      </span>
    </li>
  )
}

/**
 * „PowerPoint-Design aus Vorlage laden“: liest eine lokale PowerPoint-Vorlage (oder ein zuvor gesichertes Profil), zeigt eine
 * neutrale Zusammenfassung (Schrift, Farben, sicherer Bereich) und übernimmt sie für die PowerPoint-Exporte. Die Vorlage wird
 * nur im Browser gelesen (siehe utils/pptxTheme.ts), nicht hochgeladen und nicht gespeichert; auf Wunsch lässt sich das
 * bereinigte Profil als Datei sichern oder im Browser merken.
 */
export function PptxDesignDialog({ profile, remembered, onApply, onReset, onClose }: PptxDesignDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const id = useId()
  const [draft, setDraft] = useState<PptxDesignProfile | null>(profile)
  const [remember, setRemember] = useState(remembered)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Das Profil kam aus einer Vorlage oder Profil-Datei, die in diesem Dialog gewählt wurde */
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const style = useMemo(() => resolveStyle(draft), [draft])
  const geometry = style.geometry
  const layout = draft && draft.layoutIndex >= 0 ? draft.layouts[draft.layoutIndex] : undefined
  const levels = Math.floor((geometry.chart.height + 0.3) / (geometry.tileHeight + 0.3) + 1e-6)
  const resized = draft !== null && (Math.abs(draft.slide.width - SLIDE_SIZE.width) > 0.05 || Math.abs(draft.slide.height - SLIDE_SIZE.height) > 0.05)

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || busy) return
    const isProfile = /\.json$/i.test(file.name)
    if (isProfile && file.size > MAX_PROFILE_BYTES) {
      setError('Die Datei ist zu groß für ein Design-Profil.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      setDraft(isProfile ? parseDesignProfile(JSON.parse(await file.text())) : await readTemplateProfile(file))
      setLoaded(true)
    } catch (caught) {
      setError(caught instanceof SyntaxError ? 'Die Datei ist kein gültiges Design-Profil (kein lesbares JSON).' : designErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const saveProfile = () => {
    if (draft) downloadBlob(DESIGN_FILE_NAME, new Blob([serializeDesignProfile(draft)], { type: 'application/json;charset=utf-8' }))
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={`${id}-heading`}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(46rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 open:flex"
    >
      <h2 id={`${id}-heading`} className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-5 py-3 text-base font-bold">
        <Palette size={18} className="text-orange-700" aria-hidden />
        PowerPoint-Design aus Vorlage
      </h2>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <p className="text-sm text-slate-700">
          Liest eine lokale PowerPoint-Vorlage und übernimmt Schrift, Farben und den sicheren Bereich für das Organigramm in die
          PowerPoint-Exporte. Logo, Master und Texte der Vorlage kommen nicht in die Datei; die Signalfarben der Prüfpunkte
          (§ 99, § 93, OBS) bleiben in jedem Design gleich.
        </p>

        <p className="flex items-start gap-2 rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-900 ring-1 ring-emerald-200 ring-inset">
          <ShieldCheck size={15} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            Die Vorlage wird nur auf diesem Rechner im Browser gelesen, nicht hochgeladen und nicht gespeichert. Gelesen werden
            ausschließlich Foliengröße, Schriften, Farben und die Lage der Platzhalter – keine Bilder, keine Texte, keine
            Dokumenteigenschaften und keine Vertraulichkeitskennzeichnungen.
          </span>
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={BUTTON_SECONDARY} onClick={() => fileRef.current?.click()} disabled={busy}>
            {busy ? <LoaderCircle size={16} className="animate-spin text-blue-700" aria-hidden /> : <FileJson size={16} aria-hidden />}
            Vorlage oder Profil wählen …
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".potx,.potm,.pptx,.pptm,.json,application/json"
            className="hidden"
            aria-label="PowerPoint-Vorlage (.potx, .pptx) oder Design-Profil (.json) wählen"
            onChange={onFile}
          />
          <span className={`${HINT_TEXT} min-w-0 flex-1`}>
            Vorlage: .potx, .potm, .pptx, .pptm · Profil: .json (zuvor mit „Profil sichern“ gespeichert; lädt sofort, die Vorlage muss
            dafür nicht erreichbar sein)
          </span>
        </div>

        {busy && (
          <p role="status" className="text-sm font-semibold text-blue-800">
            Vorlage wird gelesen … Liegt die Datei im Netzlaufwerk, kann das erste Öffnen durch das Betriebssystem über eine Minute
            dauern; das Lesen selbst braucht nur wenige Sekunden.
          </p>
        )}
        {error !== null && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm font-semibold text-red-800 ring-1 ring-red-200 ring-inset">
            {error}
          </p>
        )}

        {draft === null ? (
          !busy && (
            <p className="text-sm text-slate-600">
              Zurzeit gilt der Standardentwurf (Calibri, Blau). Wählen Sie eine Vorlage, um ihr Design zu übernehmen.
            </p>
          )
        ) : (
          <section aria-label={loaded ? 'Erkanntes Design' : 'Aktives Design'} className="space-y-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-3">
            <h3 className="text-xs font-bold text-slate-700">
              {loaded ? 'Erkanntes Design' : 'Aktives Design'}
              <span className="ml-1.5 font-normal text-slate-500">(neutrale Zusammenfassung)</span>
            </h3>

            <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[9rem_1fr]">
              <dt className="text-slate-500">Foliengröße</dt>
              <dd>
                {zoll(draft.slide.width)} × {zoll(draft.slide.height)} Zoll
                {resized && (
                  <span className={HINT_TEXT}>
                    Das Format weicht vom Export ({zoll(SLIDE_SIZE.width)} × {zoll(SLIDE_SIZE.height)} Zoll) ab: Die Maße werden
                    proportional umgerechnet.
                  </span>
                )}
              </dd>

              <dt className="text-slate-500">Schrift</dt>
              <dd>
                {draft.fonts.body}
                {draft.fonts.heading !== draft.fonts.body && <span className="text-slate-500"> (Überschrift: {draft.fonts.heading})</span>}
                <span className={HINT_TEXT}>
                  Im Export: <strong className="font-semibold text-slate-700">{style.font}</strong>
                  {style.font === 'Lato' && ' (Textbreite 10 % über Calibri berücksichtigt)'}
                </span>
                {style.fontSubstituted && (
                  <span className="mt-1 flex items-start gap-1 text-xs font-semibold text-amber-800">
                    <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden />
                    Für diese Schrift sind keine Textbreiten hinterlegt; der Export nimmt Calibri, damit nichts aus den Kacheln läuft.
                  </span>
                )}
              </dd>

              <dt className="text-slate-500">Farben</dt>
              <dd className="space-y-1.5">
                <ul className="flex flex-wrap gap-x-4 gap-y-1.5" aria-label="Farbpalette des Designs">
                  {COLOR_LABELS.map(([role, label]) => (
                    <Swatch key={role} color={draft.colors[role]} label={label} />
                  ))}
                </ul>
                <ul aria-label="Hauptfarbe">
                  <Swatch color={style.palette.primary} label="Hauptfarbe für Titel und Tabellenkopf:" />
                </ul>
              </dd>

              <dt className="text-slate-500">Sicherer Bereich</dt>
              <dd>
                {draft.layouts.length === 0 ? (
                  <span className="flex items-start gap-1 text-xs font-semibold text-amber-800">
                    <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden />
                    Die Vorlage bietet kein Layout mit genug freier Fläche (mindestens {zoll(MIN_AREA.width)} × {zoll(MIN_AREA.height)}{' '}
                    Zoll ohne Dekoration). Schrift und Farben werden übernommen; die Seitenaufteilung bleibt wie bisher.
                  </span>
                ) : (
                  <>
                    <label htmlFor={`${id}-layout`} className={LABEL}>
                      Layout der Vorlage (nur Layouts ohne Dekoration im Inhaltsbereich)
                    </label>
                    <select
                      id={`${id}-layout`}
                      className={INPUT}
                      value={draft.layoutIndex}
                      onChange={(event) => setDraft(withLayout(draft, Number(event.target.value)))}
                    >
                      {draft.layouts.map((candidate, index) => (
                        <option key={`${candidate.name}-${index}`} value={index}>
                          {candidate.name} – {zoll(candidate.area.width)} × {zoll(candidate.area.height)} Zoll
                        </option>
                      ))}
                    </select>
                    {layout && (
                      <span className={`${HINT_TEXT} mt-1`}>
                        Fläche: links {zoll(layout.area.x)}, oben {zoll(layout.area.y)}, {zoll(layout.area.width)} × {zoll(layout.area.height)} Zoll
                        · Kacheln {zoll(geometry.tileHeight)} Zoll hoch, {levels} {levels === 1 ? 'Ebene' : 'Ebenen'} je Folie ·
                        Fläche und Kopfzeile sind frei von Dekoration und rechtem Randstreifen der Vorlage; Legende und Fußzeile stehen darunter
                        am unteren Folienrand (diese Zone prüft die App nicht gesondert).
                      </span>
                    )}
                  </>
                )}
              </dd>
            </dl>

            {draft.source.masters > 1 && (
              <p className="text-xs text-slate-600">Die Vorlage enthält {draft.source.masters} Folienmaster; gelesen wurde der erste.</p>
            )}
          </section>
        )}

        <label className="flex cursor-pointer items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
          <span>
            <span className="font-semibold">Im Browser merken</span>
            <span className={HINT_TEXT}>
              Speichert nur dieses bereinigte Profil (Schrift, Farben, Maße, Layout-Namen) in diesem Browser, nie die Vorlage. Ohne
              Haken gilt das Design bis zum Neuladen der Seite.
            </span>
          </span>
        </label>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={BUTTON_SECONDARY} onClick={onReset} disabled={profile === null && draft === null && !remembered}>
            Standardentwurf (Profil zurücksetzen)
          </button>
          <button type="button" className={BUTTON_SECONDARY} onClick={saveProfile} disabled={draft === null} title={`Speichert das bereinigte Profil als ${DESIGN_FILE_NAME}`}>
            Profil sichern (.json)
          </button>
        </div>
        <div className="flex gap-2">
          <button type="button" className={BUTTON_SECONDARY} onClick={() => dialogRef.current?.close()}>
            Abbrechen
          </button>
          <button type="button" className={BUTTON_PRIMARY} onClick={() => draft && onApply(draft, remember)} disabled={draft === null || busy}>
            Design übernehmen
          </button>
        </div>
      </div>
    </dialog>
  )
}
