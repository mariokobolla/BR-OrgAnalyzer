import { LOCALES, LOCALE_CODES, LOCALE_NAMES, useI18n } from '../i18n/index.ts'

/**
 * Sprachumschalter der Kopfzeile: „DE | EN | FR“. Er wechselt die Sprache der Oberfläche (und ist die Voreinstellung für die
 * PowerPoint-Folien); die Beschlussvorlagen für den Betriebsrat bleiben immer Deutsch. Jede Schaltfläche trägt den Namen der
 * Sprache in dieser Sprache selbst, damit Screenreader ihn richtig aussprechen.
 */
export function LanguageSwitch() {
  const { locale, setLocale, t } = useI18n()
  return (
    <div
      role="group"
      aria-label={t.language.groupLabel}
      title={t.language.groupTitle}
      className="inline-flex h-9 overflow-hidden rounded-md border border-slate-300 bg-white text-xs font-semibold"
    >
      {LOCALES.map((code, index) => {
        const active = code === locale
        return (
          <button
            key={code}
            type="button"
            lang={code}
            aria-pressed={active}
            aria-label={LOCALE_NAMES[code]}
            title={LOCALE_NAMES[code]}
            onClick={() => setLocale(code)}
            className={`cursor-pointer px-2 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 ${
              index > 0 ? 'border-l border-slate-300' : ''
            } ${active ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
          >
            {LOCALE_CODES[code]}
          </button>
        )
      })}
    </div>
  )
}
