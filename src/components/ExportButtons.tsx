import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import {
  ArrowRightLeft,
  ChevronDown,
  CircleQuestionMark,
  ClipboardCopy,
  FileCode,
  FileDown,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Focus,
  LoaderCircle,
  Mail,
  Merge,
  Palette,
  Presentation,
  Printer,
  Scissors,
  type LucideIcon,
} from 'lucide-react'
import type { PowerPointScope } from '../utils/pptxExport.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from './ui.ts'

interface ExportButtonsProps {
  /** Ohne geladene Organisation gibt es nichts zu speichern oder zu exportieren; Öffnen geht immer */
  disabled: boolean
  /** Die Word-Datei wird gerade erzeugt */
  wordBusy: boolean
  /** Die PowerPoint-Datei wird gerade erzeugt */
  pptxBusy: boolean
  onOpenMarkdown: () => void
  onOpenXml: () => void
  onPreview: () => void
  onWord: () => void
  /** Organigramm als PowerPoint-Datei: IST und SOLL mit Management Summary, nur das SOLL oder nur das IST */
  onPowerPoint: (scope: PowerPointScope) => void
  /** Öffnet den Dialog „PowerPoint-Design aus Vorlage“ */
  onPowerPointDesign: () => void
  /** Die PowerPoint-Exporte verwenden zurzeit das Design einer Vorlage */
  powerPointDesignActive: boolean
  onOutlookDraft: () => void
  onCopyMail: () => void
  onMarkdown: () => void
  onXml: () => void
  /**
   * Ein Fokus ist aktiv und „Fokus-Ausschnitt“ gewählt: „XML speichern“ sichert dann nur den Teilbaum (siehe `exportXml`
   * in App.tsx), nicht den Gesamtstand
   */
  xmlSavesFocus: boolean
  /** Ein Fokus ist aktiv: Nur dann lässt sich der Fokus-Teilbaum als Teil-XML speichern */
  canSaveFocus: boolean
  onFocusXml: () => void
  onSplitXml: () => void
  onMergeXml: () => void
  /** „Gestrichene / Übergangs-Stellen (Neuer AG) …“: öffnet den Einstellungsdialog des Übergangs-Exports */
  onCarveOutXml: () => void
  /** „Alle Daten für HR“ als CSV für Human Resources / Excel */
  onCsvData: () => void
  /** „TOM-Bilanz“ als CSV; nur mit Funktionsblöcken im TOM */
  onCsvTom: () => void
  canExportTomCsv: boolean
  /** Öffnet die Kurzanleitung mit Farblegende */
  onHelp: () => void
}

interface MenuItem {
  icon: LucideIcon
  /** Zusätzliche Klassen am Symbol, z. B. die Farbe oder die Drehung des Wartesymbols */
  iconClassName?: string
  label: string
  onSelect: () => void
  disabled?: boolean
  title?: string
}

/** Eine Zeile des Menüs: ein Eintrag oder eine Trennlinie zwischen zwei Gruppen. */
type MenuEntry = MenuItem | 'separator'

interface MenuButtonProps {
  icon: LucideIcon
  label: string
  title: string
  disabled?: boolean
  /** Eine Aktion des Menüs läuft: Das Symbol der Schaltfläche wird zum Wartesymbol, auch wenn das Menü geschlossen ist */
  busy?: boolean
  /** Breite des Menüs in Pixeln, passend zur Tailwind-Klasse */
  width: 256 | 320 | 384
  items: readonly MenuEntry[]
}

const WIDTH_CLASS = { 256: 'w-64', 320: 'w-80', 384: 'w-96' } as const

const MENU_ITEM =
  'flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 ' +
  'focus-visible:bg-slate-100 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent'

/**
 * Schaltfläche mit Auswahlmenü: schließt bei Klick daneben, Escape und Fokusverlust und klappt zur freien Seite auf. Mit der
 * Tastatur öffnet Pfeil nach unten das Menü; Pfeiltasten, Pos1 und Ende wählen den Eintrag, Escape schließt es.
 */
function MenuButton({ icon: Icon, label, title, disabled = false, busy = false, width, items }: MenuButtonProps) {
  /** Kante der Schaltfläche, an der das geöffnete Menü ausgerichtet ist */
  const [menuAnchor, setMenuAnchor] = useState<'left' | 'right' | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  /** Das Menü wurde mit der Tastatur geöffnet: Der erste Eintrag bekommt den Fokus, sobald es dasteht */
  const focusFirstOnOpen = useRef(false)
  const menuId = useId()
  const menuOpen = menuAnchor !== null

  useEffect(() => {
    if (!menuOpen) return
    if (focusFirstOnOpen.current) {
      focusFirstOnOpen.current = false
      menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus()
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMenuAnchor(null)
    }
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMenuAnchor(null)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onEscape)
    }
  }, [menuOpen])

  const openMenu = () => {
    // Das Menü klappt nach links auf, solange dort Platz ist; am linken Fensterrand nach rechts.
    const right = triggerRef.current?.getBoundingClientRect().right ?? width
    setMenuAnchor(right >= width ? 'right' : 'left')
  }

  const toggleMenu = () => {
    if (menuOpen) setMenuAnchor(null)
    else openMenu()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    if (!menuOpen) {
      if (event.target !== triggerRef.current || event.key !== 'ArrowDown') return
      event.preventDefault()
      focusFirstOnOpen.current = true
      openMenu()
      return
    }
    const entries = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])]
    if (entries.length === 0) return
    event.preventDefault()
    const current = entries.indexOf(document.activeElement as HTMLButtonElement)
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? entries.length - 1
          : event.key === 'ArrowDown'
            ? (current + 1) % entries.length
            : (current <= 0 ? entries.length : current) - 1
    entries[next].focus()
  }

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={onKeyDown}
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
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? menuId : undefined}
        aria-busy={busy}
        title={title}
      >
        {busy ? <LoaderCircle size={16} className="animate-spin text-blue-700" aria-hidden /> : <Icon size={16} aria-hidden />}
        {label}
        <ChevronDown size={14} aria-hidden />
      </button>
      {menuOpen && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          className={`absolute z-20 mt-1 ${WIDTH_CLASS[width]} overflow-hidden rounded-md border border-slate-200 bg-white py-1 shadow-lg ${menuAnchor === 'right' ? 'right-0' : 'left-0'}`}
        >
          {items.map((entry, index) =>
            entry === 'separator' ? (
              <hr key={`separator-${index}`} role="separator" className="my-1 border-slate-200" />
            ) : (
              <button
                key={entry.label}
                type="button"
                role="menuitem"
                className={MENU_ITEM}
                disabled={entry.disabled}
                title={entry.title}
                onClick={() => {
                  setMenuAnchor(null)
                  entry.onSelect()
                }}
              >
                <entry.icon size={16} className={`shrink-0 ${entry.iconClassName ?? ''}`} aria-hidden />
                {entry.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Aktionen der Kopfzeile in drei Gruppen, damit sie auch auf einem 14-Zoll-Laptop in einer Zeile stehen: das Menü
 * „Datei / Projekt“ (Öffnen, Sichern, Teil-XML und Übergangs-Export), das Menü „Export / Weitergeben“ (Word, PowerPoint, Outlook,
 * CSV), der Hauptbutton „Druckvorschau / PDF“ und das Hilfe-Symbol mit der Kurzanleitung.
 */
export function ExportButtons({
  disabled,
  wordBusy,
  pptxBusy,
  onOpenMarkdown,
  onOpenXml,
  onPreview,
  onWord,
  onPowerPoint,
  onPowerPointDesign,
  powerPointDesignActive,
  onOutlookDraft,
  onCopyMail,
  onMarkdown,
  onXml,
  xmlSavesFocus,
  canSaveFocus,
  onFocusXml,
  onSplitXml,
  onMergeXml,
  onCarveOutXml,
  onCsvData,
  onCsvTom,
  canExportTomCsv,
  onHelp,
}: ExportButtonsProps) {
  return (
    <>
      <MenuButton
        icon={FolderOpen}
        label="Datei / Projekt"
        title="Öffnen, Sichern, Teil-XML für große Organisationen und Übergangs-Export für den neuen Arbeitgeber"
        width={384}
        items={[
          {
            icon: FolderOpen,
            label: 'Vorlage öffnen (.md)',
            onSelect: onOpenMarkdown,
            title: 'Öffnet eine mit „Markdown (.md) sichern“ gespeicherte Beschlussvorlage samt Datenstand',
          },
          {
            icon: FileCode,
            label: 'XML öffnen (.xml)',
            onSelect: onOpenXml,
            title: 'Öffnet einen mit „XML speichern“ gesicherten Datenstand einschließlich TOM',
          },
          'separator',
          {
            icon: FileDown,
            label: 'Markdown (.md) sichern',
            onSelect: onMarkdown,
            disabled,
            title:
              'Speichert die Beschlussvorlage samt vollständigem Datenstand (IST, SOLL, Pool, TOM); „Vorlage öffnen“ lädt sie wieder',
          },
          {
            icon: FileCode,
            label: xmlSavesFocus ? 'XML speichern: Fokus-Ausschnitt (.xml)' : 'XML speichern (.xml)',
            onSelect: onXml,
            disabled,
            title: xmlSavesFocus
              ? 'Speichert den Fokus-Ausschnitt (Teilbaum mit zugehörigen Funktionsblöcken und Pool-Personen) als Teil-XML. ' +
                'Das gilt nicht als Sicherung des Gesamtstands; mit „Gesamtstand“ über den Bäumen sichert dieser Eintrag alles.'
              : 'Sichert den gesamten Datenstand (IST, SOLL, Pool und TOM) lokal als XML-Datei. „XML öffnen“ lädt sie wieder.',
          },
          'separator',
          {
            icon: Focus,
            label: 'Teil-XML: Fokus-Teilbaum speichern',
            onSelect: onFocusXml,
            disabled: disabled || !canSaveFocus,
            title: canSaveFocus
              ? 'Speichert den fokussierten Teilbaum mit zugehörigen Funktionsblöcken und Pool-Personen als Teil-XML'
              : 'Zuerst an einer Kachel „Auf Teilbaum fokussieren“ wählen',
          },
          {
            icon: Scissors,
            label: 'Teil-XML: Nach Bereichen/Abteilungen zerlegen …',
            onSelect: onSplitXml,
            disabled,
          },
          { icon: Merge, label: 'Teil-XML: Zusammenführen (Merge) …', onSelect: onMergeXml, disabled },
          {
            icon: ArrowRightLeft,
            label: 'Übergangs-Export: Gestrichene / Übergangs-Stellen (Neuer AG) …',
            onSelect: onCarveOutXml,
            disabled,
            title:
              'Erzeugt einen eigenen Datenstand für den neuen Arbeitgeber (§ 613a BGB, Übergangsmandat § 21a BetrVG): ' +
              'leeres IST, übertragene Stellen im SOLL mit Besetzungsvorschlägen',
          },
        ]}
      />

      <MenuButton
        icon={FileDown}
        label="Export / Weitergeben"
        title="Beschlussvorlage als Word-Datei, Organigramm als PowerPoint, per Outlook oder als CSV für Human Resources (Excel) weitergeben"
        disabled={disabled}
        busy={wordBusy || pptxBusy}
        width={384}
        items={[
          {
            icon: wordBusy ? LoaderCircle : FileText,
            iconClassName: wordBusy ? 'animate-spin text-blue-700' : 'text-blue-700',
            label: 'Word-Beschlussvorlage (.docx)',
            onSelect: onWord,
            disabled: wordBusy,
            title: 'Beschlussvorlage als Word-Datei herunterladen',
          },
          { icon: Mail, label: 'Outlook-Entwurf (.eml)', onSelect: onOutlookDraft },
          { icon: ClipboardCopy, label: 'Als Mail kopieren (Strg+V)', onSelect: onCopyMail },
          'separator',
          {
            icon: pptxBusy ? LoaderCircle : Presentation,
            iconClassName: pptxBusy ? 'animate-spin text-orange-700' : 'text-orange-700',
            label: 'PowerPoint: IST & SOLL (.pptx)',
            onSelect: () => onPowerPoint('both'),
            disabled: pptxBusy,
            title:
              'Management Summary, IST- und SOLL-Organigramm (Top-Down, 16:9) mit BetrVG-Farbmarkierungen sowie Mitarbeiter-Pool als ' +
              'bearbeitbare PowerPoint-Datei; mit TOM auch die TOM-Bilanz',
          },
          {
            icon: pptxBusy ? LoaderCircle : Presentation,
            iconClassName: pptxBusy ? 'animate-spin text-orange-700' : 'text-orange-700',
            label: 'PowerPoint: Nur SOLL-Organigramm (.pptx)',
            onSelect: () => onPowerPoint('soll'),
            disabled: pptxBusy,
            title: 'Nur das SOLL-Organigramm mit BetrVG-Farbmarkierungen und dem Mitarbeiter-Pool',
          },
          {
            icon: pptxBusy ? LoaderCircle : Presentation,
            iconClassName: pptxBusy ? 'animate-spin text-orange-700' : 'text-orange-700',
            label: 'PowerPoint: Nur IST-Organigramm (.pptx)',
            onSelect: () => onPowerPoint('ist'),
            disabled: pptxBusy,
            title: 'Nur das IST-Organigramm',
          },
          {
            icon: Palette,
            iconClassName: powerPointDesignActive ? 'text-emerald-700' : 'text-orange-700',
            label: powerPointDesignActive ? 'PowerPoint-Design: aktiv (ändern …)' : 'PowerPoint-Design aus Vorlage laden …',
            onSelect: onPowerPointDesign,
            title: powerPointDesignActive
              ? 'Die PowerPoint-Exporte verwenden das Design einer lokal gelesenen Vorlage: ändern oder zum Standardentwurf zurückkehren'
              : 'Liest eine lokale PowerPoint-Vorlage (.potx, .pptx) im Browser und übernimmt Schrift, Farben und den sicheren Bereich für die ' +
                'PowerPoint-Exporte; Logo, Master und Texte der Vorlage bleiben außen vor',
          },
          'separator',
          {
            icon: FileSpreadsheet,
            label: 'CSV: Alle Daten für HR (.csv)',
            onSelect: onCsvData,
            title: 'Daten für Human Resources: UTF-8 mit BOM, Semikolon und Dezimalkomma – öffnet direkt im deutschen Excel',
          },
          {
            icon: FileSpreadsheet,
            label: 'CSV: TOM-Bilanz (.csv)',
            onSelect: onCsvTom,
            disabled: !canExportTomCsv,
            title: canExportTomCsv ? undefined : 'Das TOM hat noch keine Funktionsblöcke',
          },
        ]}
      />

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
        className="grid size-9 cursor-pointer place-items-center rounded-md border border-slate-300 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        onClick={onHelp}
        aria-label="Hilfe: Kurzanleitung und Farblegende"
        title="Hilfe: Kurzanleitung, Farblegende und Tastenkürzel"
      >
        <CircleQuestionMark size={18} aria-hidden />
      </button>
    </>
  )
}
