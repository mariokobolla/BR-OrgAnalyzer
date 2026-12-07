/**
 * Tastenkürzel der Oberfläche: Strg+Z (Rückgängig), Strg+Y oder Strg+Umschalt+Z (Wiederholen) und Strg+F (Suchfeld über den
 * Bäumen). Auf dem Mac gilt die Befehlstaste statt Strg. Die Zuordnung hängt am eingegebenen Zeichen, nicht an der Lage der
 * Taste: Auf einer deutschen Tastatur (QWERTZ) ist es die Taste mit dem Z.
 */

export type ShortcutAction = 'undo' | 'redo' | 'search'

type KeyInfo = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>

/** Die Aktion zu einem Tastendruck; `null`, wenn er kein Kürzel der Oberfläche ist (auch bei Alt bzw. AltGr). */
export function shortcutAction(event: KeyInfo): ShortcutAction | null {
  if (event.altKey || !(event.ctrlKey || event.metaKey)) return null
  const key = event.key.toLowerCase()
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo'
  if (key === 'y' && !event.shiftKey) return 'redo'
  if (key === 'f' && !event.shiftKey) return 'search'
  return null
}

/** Eingabefelder, in denen man nichts tippt: Kästchen, Optionsfelder, Schaltflächen und Ähnliches. */
const NON_TEXT_INPUTS = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'image', 'file', 'range', 'color'])

/**
 * Hier tippt man Text oder wählt aus einer Liste: Strg+Z, Strg+Y und Strg+F gehören dann dem Browser (Rückgängig gilt für
 * den Text, nicht für die Organisation). Kästchen und Optionsfelder zählen nicht dazu, sie behalten nach dem Anklicken den
 * Fokus, ohne dass dort Text zu ändern wäre.
 */
export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  return target instanceof HTMLInputElement && !NON_TEXT_INPUTS.has(target.type)
}
