import { useEffect, useId, useRef, useState } from 'react'
import {
  ChevronDown,
  ClipboardCopy,
  FileCode,
  FileDown,
  FileText,
  LoaderCircle,
  Mail,
  Printer,
} from 'lucide-react'
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from './ui.ts'

interface ExportButtonsProps {
  /** Ohne geladene Organisation gibt es nichts zu exportieren */
  disabled: boolean
  /** Die Word-Datei wird gerade erzeugt */
  wordBusy: boolean
  onPreview: () => void
  onWord: () => void
  onOutlookDraft: () => void
  onCopyMail: () => void
  onMarkdown: () => void
  onXml: () => void
}

/** Breite des Outlook-Menüs in Pixeln, passend zur Klasse w-64 */
const MENU_WIDTH = 256

const MENU_ITEM =
  'flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 ' +
  'focus-visible:bg-slate-100 focus-visible:outline-none'

/**
 * Exportbereich der Kopfzeile: Druckvorschau, Word, Outlook (Auswahlmenü), Markdown und XML.
 * Die Schaltflächen stehen ohne eigenen Rahmen direkt in der Leiste und brechen dort mit um.
 */
export function ExportButtons({
  disabled,
  wordBusy,
  onPreview,
  onWord,
  onOutlookDraft,
  onCopyMail,
  onMarkdown,
  onXml,
}: ExportButtonsProps) {
  /** Kante der Outlook-Schaltfläche, an der das geöffnete Menü ausgerichtet ist */
  const [menuAnchor, setMenuAnchor] = useState<'left' | 'right' | null>(null)
  const outlookRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  const menuOpen = menuAnchor !== null

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!outlookRef.current?.contains(event.target as Node)) setMenuAnchor(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMenuAnchor(null)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const toggleMenu = () => {
    if (menuOpen) {
      setMenuAnchor(null)
      return
    }
    // Das Menü klappt nach links auf, solange dort Platz ist; am linken Fensterrand nach rechts.
    const right = triggerRef.current?.getBoundingClientRect().right ?? MENU_WIDTH
    setMenuAnchor(right >= MENU_WIDTH ? 'right' : 'left')
  }

  const choose = (action: () => void) => () => {
    setMenuAnchor(null)
    action()
  }

  return (
    <>
      <button
        type="button"
        className={BUTTON_PRIMARY}
        onClick={onPreview}
        disabled={disabled}
        title="Beschlussvorlage ansehen, drucken oder als PDF speichern"
      >
        <Printer size={16} aria-hidden />
        Druckvorschau / PDF
      </button>

      <button
        type="button"
        className={BUTTON_SECONDARY}
        onClick={onWord}
        disabled={disabled || wordBusy}
        aria-busy={wordBusy}
        title="Beschlussvorlage als Word-Datei herunterladen"
      >
        {wordBusy ? (
          <LoaderCircle size={16} className="animate-spin text-blue-700" aria-hidden />
        ) : (
          <FileText size={16} className="text-blue-700" aria-hidden />
        )}
        Word (.docx)
      </button>

      <div
        ref={outlookRef}
        className="relative"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMenuAnchor(null)
        }}
      >
        <button
          ref={triggerRef}
          type="button"
          className={BUTTON_SECONDARY}
          onClick={toggleMenu}
          disabled={disabled}
          aria-expanded={menuOpen}
          aria-controls={menuId}
          title="Beschlussvorlage per E-Mail weitergeben"
        >
          <Mail size={16} aria-hidden />
          Outlook
          <ChevronDown size={14} aria-hidden />
        </button>
        {menuOpen && (
          <div
            id={menuId}
            className={`absolute z-20 mt-1 w-64 overflow-hidden rounded-md border border-slate-200 bg-white py-1 shadow-lg ${menuAnchor === 'right' ? 'right-0' : 'left-0'}`}
          >
            <button type="button" className={MENU_ITEM} onClick={choose(onOutlookDraft)}>
              <Mail size={16} className="shrink-0" aria-hidden />
              Outlook-Entwurf (.eml)
            </button>
            <button type="button" className={MENU_ITEM} onClick={choose(onCopyMail)}>
              <ClipboardCopy size={16} className="shrink-0" aria-hidden />
              Als Mail kopieren (Strg+V)
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        className={BUTTON_SECONDARY}
        onClick={onMarkdown}
        disabled={disabled}
        title="Speichert die Vorlage samt Datenstand. Nur diese Datei lässt sich später wieder öffnen."
      >
        <FileDown size={16} aria-hidden />
        Markdown (.md)
      </button>

      <button
        type="button"
        className={BUTTON_SECONDARY}
        onClick={onXml}
        disabled={disabled}
        title="Sichert den gesamten Datenstand (IST, SOLL, Pool und TOM) lokal als XML-Datei. „XML öffnen“ lädt sie wieder."
      >
        <FileCode size={16} aria-hidden />
        XML speichern (.xml)
      </button>
    </>
  )
}
