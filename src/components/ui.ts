const BUTTON_BASE =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border font-medium transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ' +
  'disabled:cursor-not-allowed disabled:opacity-50'

export const BUTTON_PRIMARY = `${BUTTON_BASE} border-blue-800 bg-blue-800 px-3 py-1.5 text-sm text-white hover:bg-blue-900`

export const BUTTON_SECONDARY = `${BUTTON_BASE} border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100`

export const BUTTON_SMALL = `${BUTTON_BASE} border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-100`

export const ICON_BUTTON =
  'grid size-6 cursor-pointer place-items-center rounded text-slate-500 transition-colors ' +
  'hover:bg-slate-900/10 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600'

export const INPUT =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 ' +
  'placeholder:text-slate-400 focus:border-blue-600 focus:outline-2 focus:outline-blue-600/30'

export const LABEL = 'mb-1 block text-xs font-semibold text-slate-600'

export const CARD = 'rounded-xl border border-slate-200 bg-white shadow-sm'

/** Kleines Kennzeichen an Kacheln, z. B. Standort oder INT/EXT; Farben kommen hinzu. */
export const TAG = 'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset'

/** Erläuterung unter einer Auswahl in Dialogen. */
export const HINT_TEXT = 'block text-xs font-normal text-slate-500'

/** Auswahlkarte mit Optionsfeld in Dialogen; markiert die gewählte Option. */
export const RADIO_OPTION =
  'flex cursor-pointer items-start gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm ' +
  'has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50'

/** Textfarbe eines Stands des Übergangs (`StatusTone` in transferStatus.ts): gesperrt, Warnung, offen, geklärt. */
export const STATUS_TONE_TEXT = {
  blocked: 'text-rose-800',
  warning: 'text-amber-800',
  info: 'text-indigo-800',
  ok: 'text-emerald-800',
} as const
