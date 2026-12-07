import { afterEach, describe, expect, it, vi } from 'vitest'
import { DESIGN_STORAGE_KEY, clearStoredDesign, loadStoredDesign, storeDesign, type DesignStorage } from './pptxDesignStore.ts'
import { DESIGN_FORMAT, DESIGN_VERSION, serializeDesignProfile, type PptxDesignProfile } from './pptxTheme.ts'

// Erfundene Werte: Nichts davon stammt aus einer echten Vorlage.
const PROFILE: PptxDesignProfile = {
  format: DESIGN_FORMAT,
  version: DESIGN_VERSION,
  slide: { width: 13.333, height: 7.5 },
  fonts: { heading: 'Sample Sans Light', body: 'Sample Sans' },
  colors: {
    dk1: '000000',
    lt1: 'FFFFFF',
    dk2: '1A2B3C',
    lt2: 'F0F0E8',
    accent1: '7FB3D5',
    accent2: '2F6F9F',
    accent3: 'D9822B',
    accent4: '6B8E23',
    accent5: '8E44AD',
    accent6: 'C0392B',
    hlink: '0563C1',
    folHlink: '954F72',
  },
  layouts: [{ name: 'Frei', area: { x: 0.6, y: 1.5, width: 12.1, height: 4.7 }, headerRight: 12.2 }],
  layoutIndex: 0,
  source: { masters: 1, layouts: 8 },
}

function memoryStorage(initial: Record<string, string> = {}): DesignStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

const denied = (): never => {
  throw new Error('Zugriff verweigert')
}

describe('pptxDesignStore: gemerktes Design-Profil im Browser', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('merkt das Profil als bereinigtes JSON und liest es unverändert zurück', () => {
    const storage = memoryStorage()

    expect(loadStoredDesign(storage)).toBeNull()
    expect(storeDesign(PROFILE, storage)).toBe(true)

    expect(storage.data.get(DESIGN_STORAGE_KEY)).toBe(serializeDesignProfile(PROFILE))
    expect(loadStoredDesign(storage)).toEqual(PROFILE)
  })

  it('vergisst das Profil auf Wunsch', () => {
    const storage = memoryStorage()
    storeDesign(PROFILE, storage)

    clearStoredDesign(storage)

    expect(storage.data.has(DESIGN_STORAGE_KEY)).toBe(false)
    expect(loadStoredDesign(storage)).toBeNull()
  })

  it.each([
    ['kein JSON', '{das ist kein json'],
    ['ein fremdes JSON', JSON.stringify({ format: 'etwas-anderes', version: 1 })],
    ['ein verändertes Profil mit ungültiger Farbe', serializeDesignProfile({ ...PROFILE, colors: { ...PROFILE.colors, accent1: 'rot' } })],
  ])('verwirft einen beschädigten Eintrag (%s) und startet ohne Design', (_label, text) => {
    const storage = memoryStorage({ [DESIGN_STORAGE_KEY]: text })

    expect(loadStoredDesign(storage)).toBeNull()
    expect(storage.data.has(DESIGN_STORAGE_KEY)).toBe(false)
  })

  it('bricht nie ab, wenn der Speicher des Browsers gesperrt ist', () => {
    const locked: DesignStorage = { getItem: denied, setItem: denied, removeItem: denied }

    expect(loadStoredDesign(locked)).toBeNull()
    expect(storeDesign(PROFILE, locked)).toBe(false)
    expect(() => clearStoredDesign(locked)).not.toThrow()
  })

  it('bricht nie ab, wenn der Browser keinen Speicher bereitstellt', () => {
    expect(loadStoredDesign(null)).toBeNull()
    expect(storeDesign(PROFILE, null)).toBe(false)
    expect(() => clearStoredDesign(null)).not.toThrow()
  })

  it('verwendet ohne Angabe den lokalen Speicher des Browsers und übersteht dessen Fehlen oder Sperre', () => {
    const storage = memoryStorage()
    vi.stubGlobal('localStorage', storage)
    expect(storeDesign(PROFILE)).toBe(true)
    expect(loadStoredDesign()).toEqual(PROFILE)
    clearStoredDesign()
    expect(loadStoredDesign()).toBeNull()

    vi.stubGlobal('localStorage', undefined)
    expect(loadStoredDesign()).toBeNull()
    expect(storeDesign(PROFILE)).toBe(false)

    // Gesperrter Zugriff (etwa in einem eingebetteten Rahmen) löst schon beim Lesen von `localStorage` einen Fehler aus.
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: denied })
    expect(loadStoredDesign()).toBeNull()
    expect(storeDesign(PROFILE)).toBe(false)
    expect(() => clearStoredDesign()).not.toThrow()
  })
})
