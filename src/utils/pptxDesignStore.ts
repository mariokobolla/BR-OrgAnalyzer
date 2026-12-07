import { parseDesignProfile, serializeDesignProfile, type PptxDesignProfile } from './pptxTheme.ts'

/**
 * Merkt das Design-Profil für die PowerPoint-Exporte im Browser dieses Rechners, wenn der Anwender das wünscht („Im Browser
 * merken“). Gespeichert wird nur das bereinigte Profil (Schrift, Farben, Maße, Layout-Namen), nie die Vorlage selbst. Der
 * Speicher des Browsers kann fehlen oder gesperrt sein (privates Fenster, Richtlinien, manche `file://`-Seiten): Dann geht
 * der Export ohne Merken weiter, nichts bricht.
 */

export const DESIGN_STORAGE_KEY = 'br-orgboard:pptx-design'

/** Der Teil des Browser-Speichers, den dieses Modul braucht (zum Austauschen in Tests). */
export type DesignStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Der lokale Speicher des Browsers oder `null`, wenn der Zugriff scheitert. */
function browserStorage(): DesignStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** Das gemerkte Profil; `null`, wenn keins gemerkt ist. Ein beschädigter Eintrag wird verworfen. */
export function loadStoredDesign(storage: DesignStorage | null = browserStorage()): PptxDesignProfile | null {
  if (!storage) return null
  try {
    const text = storage.getItem(DESIGN_STORAGE_KEY)
    if (text === null) return null
    try {
      return parseDesignProfile(JSON.parse(text))
    } catch {
      storage.removeItem(DESIGN_STORAGE_KEY)
      return null
    }
  } catch {
    return null
  }
}

/** Merkt das Profil. Gibt `false` zurück, wenn der Browser es nicht speichern lässt. */
export function storeDesign(profile: PptxDesignProfile, storage: DesignStorage | null = browserStorage()): boolean {
  if (!storage) return false
  try {
    storage.setItem(DESIGN_STORAGE_KEY, serializeDesignProfile(profile))
    return true
  } catch {
    return false
  }
}

/** Vergisst das gemerkte Profil. */
export function clearStoredDesign(storage: DesignStorage | null = browserStorage()): void {
  try {
    storage?.removeItem(DESIGN_STORAGE_KEY)
  } catch {
    // Nichts zu vergessen, wenn der Speicher nicht erreichbar ist.
  }
}
