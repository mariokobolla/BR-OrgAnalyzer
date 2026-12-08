import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { formatDateFor, useI18n, type Locale } from '../i18n/index.ts'
import { buildCopyText, buildLabel, type BuildInfo } from '../utils/buildInfo.ts'
import { copyTextToClipboard } from '../utils/clipboard.ts'
import { APP_BUILD_INFO } from '../version.ts'

type CopyState = 'idle' | 'copied' | 'failed'

/** So lange bleibt die Rückmeldung nach dem Kopieren sichtbar. */
const FEEDBACK_MS = 2500

/** Zeitpunkt aus `src/version.ts`: `TT.MM.JJJJ HH:mm` */
const BUILT_AT = /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}:\d{2})$/

/** Zeitpunkt des Builds für den Tooltip: englisch und französisch mit Schrägstrichen (Tag vor Monat), deutsch und bei anderer Form unverändert. */
function builtAtFor(builtAt: string, locale: Locale): string {
  const match = locale === 'de' ? null : BUILT_AT.exec(builtAt)
  if (!match) return builtAt
  const [, day, month, year, time] = match
  return `${formatDateFor(`${year}-${month}-${day}`, locale)} ${time}`
}

interface VersionBadgeProps {
  /** Standard: die Version aus `src/version.ts` */
  info?: BuildInfo
}

/**
 * Dezente Versionsangabe mit Kopierknopf, damit man sie in eine Fehlermeldung oder E-Mail übernehmen kann. Angabe im Badge und
 * Text für die Zwischenablage sind Kennungen für den Support und bleiben in jeder Sprache gleich; Tooltip und Beschriftungen
 * folgen der Sprache der Oberfläche.
 */
export function VersionBadge({ info = APP_BUILD_INFO }: VersionBadgeProps) {
  const { locale, t } = useI18n()
  const text = t.help.version
  const [state, setState] = useState<CopyState>('idle')
  const buttonRef = useRef<HTMLButtonElement>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const copy = async () => {
    const copied = await copyTextToClipboard(buildCopyText(info), buttonRef.current)
    setState(copied ? 'copied' : 'failed')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), FEEDBACK_MS)
  }

  const feedback = state === 'copied' ? text.copied : state === 'failed' ? text.failed : ''

  return (
    <span
      title={text.tooltip(info.version, builtAtFor(info.builtAt, locale), info.note)}
      className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 py-0.5 pr-0.5 pl-2 font-mono text-[11px] text-slate-600 ring-1 ring-slate-200 ring-inset"
    >
      {/* Angabe und Rückmeldung teilen sich eine Zelle: Die Breite des Badges bleibt gleich, die Kopfzeile bricht nicht um. */}
      <span className="grid">
        <span className={`col-start-1 row-start-1 ${state === 'idle' ? '' : 'opacity-0'}`}>{buildLabel(info)}</span>
        {/* Bleibt im DOM, damit Screenreader die Änderung melden. */}
        <span
          role="status"
          aria-live="polite"
          className={
            state === 'idle'
              ? 'sr-only'
              : `col-start-1 row-start-1 font-semibold ${state === 'copied' ? 'text-emerald-700' : 'text-red-700'}`
          }
        >
          {feedback}
        </span>
      </span>
      <button
        ref={buttonRef}
        type="button"
        onClick={copy}
        title={text.copy}
        aria-label={text.copy}
        className="grid size-5 cursor-pointer place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/10 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
      >
        {state === 'copied' ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
      </button>
    </span>
  )
}
