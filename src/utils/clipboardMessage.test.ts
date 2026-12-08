import { afterEach, describe, expect, it, vi } from 'vitest'
import { TEXTS } from '../i18n/areas/app.ts'
import { clipboardMessage } from './clipboardMessage.ts'
import { copyFormattedEmailToClipboard } from './outlookExport.ts'
import { META } from './testScenario.ts'

/** Die beiden Fehler von `copyFormattedEmailToClipboard`, so wie die Funktion sie wirft. */
async function thrownBy(reason: 'unsupported' | 'denied'): Promise<unknown> {
  if (reason === 'unsupported') {
    vi.stubGlobal('ClipboardItem', undefined)
  } else {
    vi.stubGlobal('ClipboardItem', class {})
    vi.stubGlobal('navigator', {
      clipboard: { write: () => Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError')) },
    })
  }
  return copyFormattedEmailToClipboard(META, '# Vorlage').then(
    () => undefined,
    (error: unknown) => error,
  )
}

describe('clipboardMessage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('nennt auf Deutsch die Meldung des Fehlers unverändert; die deutschen Texte des Wörterbuchs sind genau diese Meldungen', async () => {
    for (const reason of ['unsupported', 'denied'] as const) {
      const error = await thrownBy(reason)
      expect(error).toBeInstanceOf(Error)
      expect(clipboardMessage(error, 'de')).toBe((error as Error).message)
      expect(clipboardMessage(error)).toBe(TEXTS.de.clipboard[reason])
    }
  })

  it.each(['en', 'fr'] as const)('übersetzt in %s die beiden bekannten Fehler', async (locale) => {
    for (const reason of ['unsupported', 'denied'] as const) {
      const message = clipboardMessage(await thrownBy(reason), locale)
      expect(message).toBe(TEXTS[locale].clipboard[reason])
      expect(message).not.toBe(TEXTS.de.clipboard[reason])
    }
  })

  it.each(['en', 'fr'] as const)('stellt in %s jeder anderen Meldung einen Satz voran und nennt das Original', (locale) => {
    const message = clipboardMessage(new Error('Write permission denied.'), locale)

    expect(message).toBe(TEXTS[locale].errors.withOriginal(TEXTS[locale].clipboard.failed, 'Write permission denied.'))
    expect(message).toContain(TEXTS[locale].clipboard.failed)
    expect(message).toContain('Write permission denied.')
  })

  it.each(['de', 'en', 'fr'] as const)('nennt in %s ohne Fehlerobjekt nur den Satz „Kopieren war nicht möglich“', (locale) => {
    expect(clipboardMessage('kaputt', locale)).toBe(TEXTS[locale].clipboard.failed)
    expect(clipboardMessage(undefined, locale)).toBe(TEXTS[locale].clipboard.failed)
  })
})
