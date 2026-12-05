import type { MeetingMeta } from '../types.ts'
import { downloadBlob } from './download.ts'
import { buildEmailHtml, stripFrontmatter } from './markdownHtml.ts'
import { DOCUMENT_TITLE, agendaLabel, meetingFileName } from './meetingDocument.ts'

/** Betreff nach dem Muster „BR-Beschlussvorlage: <Titel> - TOP <TOP>“. */
export function emailSubject(meta: MeetingMeta): string {
  const title = meta.title.replace(/\s+/g, ' ').trim() || 'Reorganisation'
  const agenda = agendaLabel(meta)
  return `${DOCUMENT_TITLE}: ${title}${agenda === '' ? '' : ` - ${agenda}`}`
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
  }
  return btoa(binary)
}

/** Kodiert einen Kopfzeilenwert mit Nicht-ASCII-Zeichen nach RFC 2047, ohne Zeichen zu zerteilen. */
function encodeHeaderValue(value: string): string {
  if (/^[\x20-\x7E]*$/.test(value)) return value
  const encoder = new TextEncoder()
  const words: string[] = []
  let word = ''
  for (const char of value) {
    // 45 Bytes ergeben 60 Base64-Zeichen; mit Rahmen bleibt jedes Wort unter der Grenze von 75 Zeichen.
    if (encoder.encode(word + char).length > 45) {
      words.push(word)
      word = ''
    }
    word += char
  }
  words.push(word)
  return words.map((part) => `=?UTF-8?B?${toBase64(encoder.encode(part))}?=`).join('\r\n ')
}

/**
 * Baut einen E-Mail-Entwurf im Format RFC 822 (.eml). Der Kopf `X-Unsent: 1` lässt Outlook die Datei
 * als bearbeitbare neue Nachricht öffnen statt als empfangene Mail.
 */
export function buildOutlookDraft(meta: MeetingMeta, markdownContent: string): string {
  const subject = emailSubject(meta)
  const body = toBase64(new TextEncoder().encode(buildEmailHtml(markdownContent, subject)))
  return [
    'MIME-Version: 1.0',
    'X-Unsent: 1',
    `Subject: ${encodeHeaderValue(subject)}`,
    'Content-Type: text/html; charset="utf-8"',
    'Content-Transfer-Encoding: base64',
    '',
    ...(body.match(/.{1,76}/g) ?? []),
    '',
  ].join('\r\n')
}

/** Lädt die Beschlussvorlage als Outlook-Entwurf (.eml) herunter und gibt den Dateinamen zurück. */
export function downloadOutlookDraft(meta: MeetingMeta, markdownContent: string): string {
  const fileName = meetingFileName(meta, undefined, 'eml')
  downloadBlob(fileName, new Blob([buildOutlookDraft(meta, markdownContent)], { type: 'message/rfc822' }))
  return fileName
}

/**
 * Legt die formatierte Beschlussvorlage in die Zwischenablage: als HTML zum Einfügen in eine
 * geöffnete Outlook-Nachricht (Strg+V) und zusätzlich als reinen Text.
 * Schlägt das fehl, enthält der Fehler eine Meldung für die Anzeige in der Oberfläche.
 */
export async function copyFormattedEmailToClipboard(meta: MeetingMeta, markdownContent: string): Promise<void> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    throw new Error(
      'Dieser Browser kann keinen formatierten Text in die Zwischenablage legen. Bitte den Outlook-Entwurf (.eml) verwenden.',
    )
  }
  const html = buildEmailHtml(markdownContent, emailSubject(meta))
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([stripFrontmatter(markdownContent)], { type: 'text/plain' }),
      }),
    ])
  } catch (cause) {
    throw new Error(
      'Der Browser hat den Zugriff auf die Zwischenablage nicht erlaubt. Bitte den Outlook-Entwurf (.eml) verwenden.',
      { cause },
    )
  }
}
