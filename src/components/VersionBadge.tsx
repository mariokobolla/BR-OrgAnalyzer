import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { buildCopyText, buildLabel, type BuildInfo } from '../utils/buildInfo.ts'
import { copyTextToClipboard } from '../utils/clipboard.ts'
import { APP_BUILD_INFO } from '../version.ts'

type CopyState = 'idle' | 'copied' | 'failed'

/** So lange bleibt die Rückmeldung nach dem Kopieren sichtbar. */
const FEEDBACK_MS = 2500

interface VersionBadgeProps {
  /** Standard: die Version aus `src/version.ts` */
  info?: BuildInfo
}

/** Dezente Versionsangabe mit Kopierknopf, damit man sie in eine Fehlermeldung oder E-Mail übernehmen kann. */
export function VersionBadge({ info = APP_BUILD_INFO }: VersionBadgeProps) {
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

  const feedback = state === 'copied' ? '✓ Kopiert!' : state === 'failed' ? 'Kopieren nicht möglich' : ''

  return (
    <span
      title={`${info.version} vom ${info.builtAt} Uhr\n${info.note}`}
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
        title="Versionsangabe kopieren"
        aria-label="Versionsangabe kopieren"
        className="grid size-5 cursor-pointer place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/10 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
      >
        {state === 'copied' ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
      </button>
    </span>
  )
}
