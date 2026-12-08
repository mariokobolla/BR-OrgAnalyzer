import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Copy, Printer, X } from 'lucide-react'
import type { MeetingMeta } from '../types.ts'
import { useI18n } from '../i18n/index.ts'
import { clipboardMessage } from '../utils/clipboardMessage.ts'
import { renderMarkdownHtml } from '../utils/markdownHtml.ts'
import { meetingFileName } from '../utils/meetingDocument.ts'
import { copyFormattedEmailToClipboard } from '../utils/outlookExport.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from './ui.ts'

interface DocumentViewerModalProps {
  meta: MeetingMeta
  /** Beschlussvorlage als Markdown, mit oder ohne Frontmatter */
  markdown: string
  onClose: () => void
}

interface Status {
  kind: 'success' | 'error'
  text: string
}

/** Gilt nur, solange die Vorschau offen ist; der Ausdruck der übrigen Oberfläche bleibt unberührt. */
const PAGE_RULE = '@page { size: A4; margin: 2cm; }'

/**
 * Vorschau der Beschlussvorlage mit Druckfunktion. Solange der Dialog offen ist, steht die Vorlage
 * zusätzlich in einem Druckbereich direkt unter <body>: Beim Drucken blendet index.css die Oberfläche
 * aus und gibt nur diesen Bereich aus, sodass er sauber über mehrere Seiten umbricht.
 */
export function DocumentViewerModal({ meta, markdown, onClose }: DocumentViewerModalProps) {
  const { locale, t } = useI18n()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const headingId = useId()
  const [status, setStatus] = useState<Status | null>(null)
  const html = useMemo(() => renderMarkdownHtml(markdown, 'document'), [markdown])

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  // Der Browser schlägt den Seitentitel als Dateinamen vor, wenn die Vorlage als PDF gespeichert wird.
  useEffect(() => {
    const previous = document.title
    document.title = meetingFileName(meta, undefined, 'pdf').replace(/\.pdf$/, '')
    return () => {
      document.title = previous
    }
  }, [meta])

  useEffect(() => {
    if (!status) return
    const timer = setTimeout(() => setStatus(null), 5000)
    return () => clearTimeout(timer)
  }, [status])

  const copy = async () => {
    try {
      await copyFormattedEmailToClipboard(meta, markdown)
      setStatus({ kind: 'success', text: t.app.clipboard.copied })
    } catch (error) {
      setStatus({ kind: 'error', text: clipboardMessage(error, locale) })
    }
  }

  return (
    <>
      <dialog
        ref={dialogRef}
        onClose={onClose}
        aria-labelledby={headingId}
        className="m-auto h-[calc(100vh-2rem)] max-h-none w-[min(64rem,calc(100vw-2rem))] max-w-none flex-col overflow-hidden rounded-xl border border-slate-300 bg-slate-200 p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/60 open:flex"
      >
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-300 bg-white px-4 py-2.5">
          <h2 id={headingId} className="mr-auto text-base font-bold">
            {t.app.viewer.title}
          </h2>
          <span
            role="status"
            className={`text-sm font-semibold ${status?.kind === 'error' ? 'text-red-700' : 'text-emerald-700'}`}
          >
            {status?.text}
          </span>
          <button type="button" className={BUTTON_PRIMARY} onClick={() => window.print()}>
            <Printer size={16} aria-hidden />
            {t.app.viewer.print}
          </button>
          <button type="button" className={BUTTON_SECONDARY} onClick={copy}>
            <Copy size={16} aria-hidden />
            {t.app.viewer.copy}
          </button>
          {/* close() statt onClose: So gibt der Browser den Fokus an die auslösende Schaltfläche zurück. */}
          <button type="button" className={BUTTON_SECONDARY} onClick={() => dialogRef.current?.close()}>
            <X size={16} aria-hidden />
            {t.common.close}
          </button>
        </div>

        {locale !== 'de' && (
          <p className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs font-semibold text-amber-900">
            {t.document.germanOnlyBanner}
          </p>
        )}

        <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
          <article
            lang="de"
            className="br-document mx-auto max-w-[210mm] bg-white px-[8mm] py-[10mm] shadow-md sm:px-[16mm] sm:py-[16mm]"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </div>
      </dialog>

      {createPortal(
        <>
          <style>{PAGE_RULE}</style>
          <div lang="de" className="br-document br-print-root" dangerouslySetInnerHTML={{ __html: html }} />
        </>,
        document.body,
      )}
    </>
  )
}
