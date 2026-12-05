import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MeetingMeta } from '../types.ts'
import { buildOutlookDraft, copyFormattedEmailToClipboard, emailSubject } from './outlookExport.ts'
import { META } from './testScenario.ts'

const MARKDOWN = [
  '---',
  'titel: Nur für die Maschine',
  '---',
  '',
  '# BR-Beschlussvorlage: Größenänderung',
  '',
  '| Nr. | Maßnahme |',
  '| --- | --- |',
  '| 1 | Versetzung |',
  '',
].join('\n')

function fromBase64(base64: string): string {
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)))
}

/** Zerlegt den Entwurf wie ein Mailprogramm: Kopfzeilen entfalten, Rumpf dekodieren. */
function parseDraft(draft: string) {
  const separator = draft.indexOf('\r\n\r\n')
  const headers = new Map(
    draft
      .slice(0, separator)
      .replace(/\r\n[ \t]+/g, ' ')
      .split('\r\n')
      .map((line): [string, string] => [line.slice(0, line.indexOf(': ')), line.slice(line.indexOf(': ') + 2)]),
  )
  const subject = (headers.get('Subject') ?? '').replace(/=\?UTF-8\?B\?([^?]*)\?=\s*/g, (_word, base64: string) =>
    fromBase64(base64),
  )
  return { headers, subject, html: fromBase64(draft.slice(separator + 4).replace(/\r\n/g, '')) }
}

describe('emailSubject', () => {
  it('nennt Titel und Tagesordnungspunkt', () => {
    expect(emailSubject(META)).toBe('BR-Beschlussvorlage: Reorganisation PWM - TOP 4.1')
    expect(emailSubject({ ...META, agendaItem: 'TOP 4.1 Business Services' })).toBe(
      'BR-Beschlussvorlage: Reorganisation PWM - TOP 4.1 Business Services',
    )
    expect(emailSubject({ ...META, title: '  ', agendaItem: '' })).toBe('BR-Beschlussvorlage: Reorganisation')
  })
})

describe('buildOutlookDraft', () => {
  it('erzeugt einen bearbeitbaren HTML-Entwurf nach RFC 822', () => {
    const draft = buildOutlookDraft(META, MARKDOWN)
    const { headers, html } = parseDraft(draft)

    expect([...headers]).toEqual([
      ['MIME-Version', '1.0'],
      ['X-Unsent', '1'],
      ['Subject', 'BR-Beschlussvorlage: Reorganisation PWM - TOP 4.1'],
      ['Content-Type', 'text/html; charset="utf-8"'],
      ['Content-Transfer-Encoding', 'base64'],
    ])
    // Nur ASCII, nur CRLF als Zeilenende und keine Zeile über 76 Zeichen
    expect(draft).toMatch(/^[\x20-\x7E\r\n]*$/)
    expect(draft.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
    expect(Math.max(...draft.split('\r\n').map((line) => line.length))).toBeLessThanOrEqual(76)

    expect(html).toContain('<title>BR-Beschlussvorlage: Reorganisation PWM - TOP 4.1</title>')
    expect(html).toMatch(/<h1 style="[^"]+">BR-Beschlussvorlage: Größenänderung<\/h1>/)
    expect(html).toMatch(/<table style="[^"]*border-collapse:collapse;[^"]*">/)
    expect(html).not.toContain('Nur für die Maschine')
  })

  it('kodiert Umlaute und Sonderzeichen im Betreff, ohne Zeichen zu zerteilen', () => {
    const meta: MeetingMeta = {
      ...META,
      title: 'Reorganisation Geschäftsfeld Süd – Größenänderung der Einheiten Öffentlichkeitsarbeit 🚀 und Übergänge',
    }
    const draft = buildOutlookDraft(meta, MARKDOWN)
    const subjectLines = draft.split('\r\n').slice(2, draft.split('\r\n').indexOf('Content-Type: text/html; charset="utf-8"'))

    expect(subjectLines.length).toBeGreaterThan(2)
    expect(subjectLines[0]).toMatch(/^Subject: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/)
    for (const line of subjectLines.slice(1)) expect(line).toMatch(/^ =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/)
    // parseDraft dekodiert jedes Wort einzeln und scheitert an einem zerteilten Zeichen.
    expect(parseDraft(draft).subject).toBe(emailSubject(meta))
  })
})

describe('copyFormattedEmailToClipboard', () => {
  afterEach(() => vi.unstubAllGlobals())

  function stubClipboard(write: (items: unknown[]) => Promise<void>) {
    vi.stubGlobal(
      'ClipboardItem',
      class {
        items: Record<string, Blob>
        constructor(items: Record<string, Blob>) {
          this.items = items
        }
      },
    )
    vi.stubGlobal('navigator', { clipboard: { write } })
  }

  it('legt die Vorlage als formatiertes HTML und als reinen Text ab', async () => {
    const write = vi.fn(async (_items: unknown[]) => {})
    stubClipboard(write)

    await copyFormattedEmailToClipboard(META, MARKDOWN)

    expect(write).toHaveBeenCalledTimes(1)
    const [item] = write.mock.calls[0][0] as { items: Record<string, Blob> }[]
    expect(Object.keys(item.items)).toEqual(['text/html', 'text/plain'])
    expect(item.items['text/html'].type).toBe('text/html')
    expect(await item.items['text/html'].text()).toMatch(/<td style="[^"]*border:1px solid #ccc;[^"]*">/)
    expect(await item.items['text/plain'].text()).toBe(MARKDOWN.slice(MARKDOWN.indexOf('# BR')))
  })

  it('meldet verständlich, wenn die Zwischenablage gesperrt ist oder fehlt', async () => {
    stubClipboard(() => Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError')))
    await expect(copyFormattedEmailToClipboard(META, MARKDOWN)).rejects.toThrow(
      'Der Browser hat den Zugriff auf die Zwischenablage nicht erlaubt.',
    )

    vi.unstubAllGlobals()
    vi.stubGlobal('ClipboardItem', undefined)
    await expect(copyFormattedEmailToClipboard(META, MARKDOWN)).rejects.toThrow(
      'Dieser Browser kann keinen formatierten Text in die Zwischenablage legen.',
    )
  })
})
