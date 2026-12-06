import { useEffect, useId, useRef, useState } from 'react'
import {
  ChevronDown,
  ClipboardCopy,
  FileCode,
  FileDown,
  FileStack,
  FileText,
  Focus,
  LoaderCircle,
  Mail,
  Merge,
  Printer,
  Scissors,
  type LucideIcon,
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
  /** Ein Fokus ist aktiv: Nur dann lässt sich der Fokus-Teilbaum als Teil-XML speichern */
  canSaveFocus: boolean
  onFocusXml: () => void
  onSplitXml: () => void
  onMergeXml: () => void
}

interface MenuItem {
  icon: LucideIcon
  label: string
  onSelect: () => void
  disabled?: boolean
  title?: string
}

interface MenuButtonProps {
  icon: LucideIcon
  label: string
  title: string
  disabled: boolean
  /** Breite des Menüs in Pixeln, passend zur Tailwind-Klasse */
  width: 256 | 320
  items: readonly MenuItem[]
}

const WIDTH_CLASS = { 256: 'w-64', 320: 'w-80' } as const

const MENU_ITEM =
  'flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 ' +
  'focus-visible:bg-slate-100 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent'

/** Schaltfläche mit Auswahlmenü: schließt bei Klick daneben, Escape und Fokusverlust und klappt zur freien Seite auf. */
function MenuButton({ icon: Icon, label, title, disabled, width, items }: MenuButtonProps) {
  /** Kante der Schaltfläche, an der das geöffnete Menü ausgerichtet ist */
  const [menuAnchor, setMenuAnchor] = useState<'left' | 'right' | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  const menuOpen = menuAnchor !== null

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMenuAnchor(null)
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
    const right = triggerRef.current?.getBoundingClientRect().right ?? width
    setMenuAnchor(right >= width ? 'right' : 'left')
  }

  return (
    <div
      ref={rootRef}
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
        title={title}
      >
        <Icon size={16} aria-hidden />
        {label}
        <ChevronDown size={14} aria-hidden />
      </button>
      {menuOpen && (
        <div
          id={menuId}
          className={`absolute z-20 mt-1 ${WIDTH_CLASS[width]} overflow-hidden rounded-md border border-slate-200 bg-white py-1 shadow-lg ${menuAnchor === 'right' ? 'right-0' : 'left-0'}`}
        >
          {items.map(({ icon: ItemIcon, label: itemLabel, onSelect, disabled: itemDisabled, title: itemTitle }) => (
            <button
              key={itemLabel}
              type="button"
              className={MENU_ITEM}
              disabled={itemDisabled}
              title={itemTitle}
              onClick={() => {
                setMenuAnchor(null)
                onSelect()
              }}
            >
              <ItemIcon size={16} className="shrink-0" aria-hidden />
              {itemLabel}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Exportbereich der Kopfzeile: Druckvorschau, Word, Outlook (Auswahlmenü), Markdown, XML und das Menü „Teil-XML“ für große
 * Organisationen. Die Schaltflächen stehen ohne eigenen Rahmen direkt in der Leiste und brechen dort mit um.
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
  canSaveFocus,
  onFocusXml,
  onSplitXml,
  onMergeXml,
}: ExportButtonsProps) {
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

      <MenuButton
        icon={Mail}
        label="Outlook"
        title="Beschlussvorlage per E-Mail weitergeben"
        disabled={disabled}
        width={256}
        items={[
          { icon: Mail, label: 'Outlook-Entwurf (.eml)', onSelect: onOutlookDraft },
          { icon: ClipboardCopy, label: 'Als Mail kopieren (Strg+V)', onSelect: onCopyMail },
        ]}
      />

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

      <MenuButton
        icon={FileStack}
        label="Teil-XML"
        title="Große Organisationen: Teilbaum als Teil-XML speichern, nach Bereichen zerlegen oder Teil-XMLs zusammenführen"
        disabled={disabled}
        width={320}
        items={[
          {
            icon: Focus,
            label: 'Fokus-Teilbaum speichern',
            onSelect: onFocusXml,
            disabled: !canSaveFocus,
            title: canSaveFocus
              ? 'Speichert den fokussierten Teilbaum mit zugehörigen Funktionsblöcken und Pool-Personen als Teil-XML'
              : 'Zuerst an einer Kachel „Auf Teilbaum fokussieren“ wählen',
          },
          { icon: Scissors, label: 'Nach Bereichen/Abteilungen zerlegen …', onSelect: onSplitXml },
          { icon: Merge, label: 'Teil-XML zusammenführen (Merge) …', onSelect: onMergeXml },
        ]}
      />
    </>
  )
}
