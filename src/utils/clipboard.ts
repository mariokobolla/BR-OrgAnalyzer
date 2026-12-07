/**
 * Kopiert Text in die Zwischenablage und meldet, ob es geklappt hat.
 *
 * Wo die Clipboard-API fehlt oder die Berechtigung verweigert wird (etwa bei einer lokal geöffneten HTML-Datei oder in
 * älteren Browsern), dient ein verstecktes Textfeld mit `execCommand('copy')` als Rückfall. `host` ist das auslösende
 * Element: In einem modalen Dialog ist alles außerhalb inert und lässt sich nicht markieren, das Textfeld muss deshalb im
 * selben Dialog liegen.
 */
export async function copyTextToClipboard(text: string, host?: Element | null): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Berechtigung verweigert oder kein sicherer Kontext: weiter mit dem Rückfall
    }
  }
  return copyViaTextarea(text, host)
}

function copyViaTextarea(text: string, host?: Element | null): boolean {
  if (typeof document.execCommand !== 'function') return false

  const area = document.createElement('textarea')
  area.value = text
  area.readOnly = true
  area.tabIndex = -1
  area.setAttribute('aria-hidden', 'true')
  area.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none'

  const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const parent = host?.closest('dialog') ?? document.body
  parent.append(area)
  try {
    area.focus({ preventScroll: true })
    area.select()
    area.setSelectionRange(0, text.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    area.remove()
    previouslyFocused?.focus({ preventScroll: true })
  }
}
