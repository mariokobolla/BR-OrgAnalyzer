import { Marked, type RendererObject } from 'marked'
import { DOCUMENT_TEXT, NOTE_LINES, SECTION_TITLES, sectionTitles } from './meetingDocument.ts'
import { TOM_ALERT_TITLE } from './tom.ts'

/**
 * email: alle Formatierungen als Inline-Styles, weil Outlook Stylesheets weitgehend ignoriert.
 * document: schlanke Elemente mit wenigen Klassen; das Aussehen kommt aus `.br-document` in index.css.
 */
export type HtmlMode = 'email' | 'document'

const FONT = "Aptos,Calibri,'Segoe UI',Arial,sans-serif"
const MONO = "Consolas,'Courier New',monospace"

export const EMAIL_BODY_STYLE = `font-family:${FONT};font-size:11pt;line-height:1.4;color:#1f2937;`

const EMAIL_STYLES: Record<string, string> = {
  h1: `font-family:${FONT};font-size:18pt;font-weight:bold;color:#1e3a8a;margin:0 0 10pt 0;`,
  h2: `font-family:${FONT};font-size:14pt;font-weight:bold;color:#1e3a8a;margin:18pt 0 6pt 0;padding-bottom:3pt;border-bottom:1px solid #cbd5e1;`,
  h3: `font-family:${FONT};font-size:12pt;font-weight:bold;color:#1e3a8a;margin:14pt 0 4pt 0;`,
  p: `font-family:${FONT};font-size:11pt;margin:0 0 8pt 0;`,
  // Outlook rückt nur über den Außenabstand ein; mit Innenabstand stünden die Aufzählungszeichen links außerhalb des Textes.
  ul: 'margin:0 0 8pt 18pt;padding:0;',
  ol: 'margin:0 0 8pt 18pt;padding:0;',
  li: `font-family:${FONT};font-size:11pt;margin:0 0 3pt 0;`,
  // Volle Breite, damit Outlook breite Tabellen an das Fenster anpasst, statt sie rechts abzuschneiden.
  table: 'width:100%;border-collapse:collapse;border:1px solid #ccc;margin:0;',
  th: `font-family:${FONT};font-size:9pt;font-weight:bold;text-align:left;vertical-align:top;border:1px solid #ccc;padding:3pt 5pt;background-color:#e8edf7;`,
  td: `font-family:${FONT};font-size:9pt;vertical-align:top;border:1px solid #ccc;padding:3pt 5pt;`,
  code: `font-family:${MONO};font-size:10pt;background-color:#f1f5f9;`,
  hr: 'border:0;border-top:1px solid #ccc;margin:14pt 0;',
}

const EMAIL_PRE_FONT = `font-family:${MONO};font-size:9pt;`

// Ohne Außenabstand: Outlook macht aus jeder Zeile einen eigenen Absatz und würde den Abstand zwischen alle Zeilen setzen.
const EMAIL_PRE = `${EMAIL_PRE_FONT}line-height:1.25;white-space:pre;background-color:#f8fafc;border:1px solid #ddd;padding:8pt;margin:0;`

/** Abstand nach Tabellen und dem Organigramm; deren eigenen Außenabstand übergeht Outlook. */
const EMAIL_SPACER = '<p style="margin:0;font-size:8pt;line-height:8pt;">&nbsp;</p>'

/** Warnkasten (Zitatblock im Markdown): Rand und Hintergrund stellt Outlook in einer Tabellenzelle am zuverlässigsten dar. */
const EMAIL_NOTICE_TABLE = 'width:100%;border-collapse:collapse;margin:0;'
const EMAIL_NOTICE_CELL =
  'border:1px solid #fca5a5;border-left:4px solid #b91c1c;background-color:#fef2f2;padding:6pt 10pt;'
/** Prüfhinweis zur Weiterbeschäftigung: gelb statt rot, denn er ist kein Konflikt mit der Regelungsabrede. */
const EMAIL_NOTICE_CELL_AMBER =
  'border:1px solid #fcd34d;border-left:4px solid #b45309;background-color:#fffbeb;padding:6pt 10pt;'

const EMAIL_BADGE = 'display:inline-block;padding:1pt 5pt;font-weight:bold;white-space:nowrap;'

const EMAIL_BOX = "font-family:'Segoe UI Symbol','MS Gothic',sans-serif;font-size:13pt;"

/** Farbliche Kennzeichnung der Maßnahmen in Tabellen, passend zu den Kacheln der Oberfläche. */
const BADGES: Record<string, { className: string; style: string }> = {
  Versetzung: {
    className: 'badge-transfer',
    style: 'background-color:#fef9c3;color:#713f12;border:1px solid #eab308;',
  },
  Höhergruppierung: {
    className: 'badge-upgrade',
    style: 'background-color:#f3e8ff;color:#581c87;border:1px solid #a855f7;',
  },
  Rückgruppierung: {
    className: 'badge-downgrade',
    style: 'background-color:#ffe4e6;color:#881337;border:1px solid #f43f5e;',
  },
  'Ein-/Umgruppierung': {
    className: 'badge-regrade',
    style: 'background-color:#ede9fe;color:#4c1d95;border:1px solid #8b5cf6;',
  },
  'Einstellung / Zugang': {
    className: 'badge-arrival',
    style: 'background-color:#dcfce7;color:#14532d;border:1px solid #22c55e;',
  },
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Entfernt das YAML-Frontmatter; übrig bleibt die Beschlussvorlage. */
export function stripFrontmatter(markdown: string): string {
  return markdown.replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '').trimStart()
}

/** Macht aus dem Maßnahmennamen ein Badge und aus `[ ]` bzw. `[x]` ein Ankreuzfeld. */
function decorateCell(content: string, mode: HtmlMode): string {
  const badge = BADGES[content]
  if (badge) {
    return mode === 'email'
      ? `<span style="${EMAIL_BADGE}${badge.style}">${content}</span>`
      : `<span class="badge ${badge.className}">${content}</span>`
  }
  return content.replace(/\[( |x|X)\]/g, (_match, mark: string) => {
    const symbol = mark === ' ' ? '&#9744;' : '&#9746;'
    return mode === 'email' ? `<span style="${EMAIL_BOX}">${symbol}</span>` : `<span class="box">${symbol}</span>`
  })
}

function createRenderer(mode: HtmlMode): RendererObject {
  return {
    // HTML im Markdown wird als Text angezeigt und nie als Markup übernommen.
    html({ text }) {
      return escapeHtml(text)
    },
    link({ tokens }) {
      return this.parser.parseInline(tokens)
    },
    image({ text }) {
      return escapeHtml(text)
    },
    // Aufgabenlisten (`- [ ] …`) erscheinen wie die Ankreuzfelder in den Tabellen.
    checkbox({ checked }) {
      const symbol = checked ? '&#9746;' : '&#9744;'
      return mode === 'email' ? `<span style="${EMAIL_BOX}">${symbol}</span> ` : `<span class="box">${symbol}</span> `
    },
    // Zitatblöcke sind Warnkästen und rot; nur die Prüfhinweise zur Weiterbeschäftigung und zu Betriebsänderung und
    // Sozialplan (TOM) sind gelb, ebenso die Kästen des Cockpit-Abschnitts (siehe `markCockpitNotices`).
    blockquote({ tokens }) {
      const body = this.parser.parse(tokens)
      const amber = [DOCUMENT_TEXT.continuedEmploymentTitle, TOM_ALERT_TITLE].some((title) =>
        body.startsWith(`<p><strong>${escapeHtml(title)}`),
      )
      return `<blockquote${amber ? ' class="notice-amber"' : ''}>\n${body}</blockquote>\n`
    },
    tablecell(token) {
      const tag = token.header ? 'th' : 'td'
      const align = token.align ? ` align="${token.align}"` : ''
      return `<${tag}${align}>${decorateCell(this.parser.parseInline(token.tokens), mode)}</${tag}>\n`
    },
  }
}

const MARKED: Record<HtmlMode, Marked> = {
  email: new Marked({ gfm: true, renderer: createRenderer('email') }),
  document: new Marked({ gfm: true, renderer: createRenderer('document') }),
}

/** Überschriften des Cockpit-Abschnitts im HTML: Bank SE und Käufer-Niederlassung, mit und ohne TOM-Abschnitt davor. */
const COCKPIT_HEADINGS: readonly string[] = [false, true].flatMap((withTom) =>
  (['bank', 'buyer'] as const).map((role) => `<h2>${escapeHtml(sectionTitles(withTom, role).cockpit)}</h2>`),
)

/**
 * Die Warnkästen des Cockpit-Abschnitts (Zitatblöcke bis zur nächsten Überschrift 2. Ebene) sind gelb: Sie geben die Aussagen der
 * Auswertungen wieder; rot bleibt dem Warnkasten zur Konzern-Regelungsabrede vorbehalten. Ohne den Abschnitt bleibt das HTML unverändert.
 */
function markCockpitNotices(html: string): string {
  for (const heading of COCKPIT_HEADINGS) {
    const start = html.indexOf(heading)
    if (start < 0) continue
    const from = start + heading.length
    const next = html.indexOf('<h2', from)
    const to = next < 0 ? html.length : next
    return (
      html.slice(0, from) +
      html.slice(from, to).replaceAll('<blockquote>', '<blockquote class="notice-amber">') +
      html.slice(to)
    )
  }
  return html
}

function applyEmailStyles(html: string): string {
  return html
    .replace(/<pre><code[^>]*>/g, `<pre style="${EMAIL_PRE}"><code style="${EMAIL_PRE_FONT}">`)
    .replace(
      /<(th|td)(?: align="(left|center|right)")?>/g,
      (_match, tag: string, align?: string) =>
        `<${tag} style="${EMAIL_STYLES[tag]}${align ? `text-align:${align};` : ''}">`,
    )
    .replace(/<(h1|h2|h3|p|ul|ol|li|table|hr|code)>/g, (_match, tag: string) => `<${tag} style="${EMAIL_STYLES[tag]}">`)
    .replace(
      /<blockquote class="notice-amber">/g,
      `<table style="${EMAIL_NOTICE_TABLE}"><tr><td style="${EMAIL_NOTICE_CELL_AMBER}">`,
    )
    .replace(/<blockquote>/g, `<table style="${EMAIL_NOTICE_TABLE}"><tr><td style="${EMAIL_NOTICE_CELL}">`)
    .replace(/<\/blockquote>/g, '</td></tr></table>')
    .replace(/<\/(?:table|pre)>/g, `$&\n${EMAIL_SPACER}`)
}

/** Zeilen im Organigramm, ab denen der Druck eine kleinere Schrift braucht (siehe index.css). */
const LONG_LINE = 110

/** Der leere Aufzählungspunkt, den die Markdown-Vorlage als Platz für Notizen vorsieht */
const NOTES_PLACEHOLDER = /<ul>\s*<li>\s*<\/li>\s*<\/ul>/

const NOTES_BLOCK = `<div class="notes">${'<div class="note-line"></div>'.repeat(NOTE_LINES)}</div>`

/** Überschriften des Organigramms in jeder Nummerierung: ohne TOM- und Cockpit-Abschnitt 7, mit einem von beiden 8, mit beiden 9. */
const TREE_TITLES: readonly string[] = [
  ...new Set([false, true].flatMap((withTom) => [false, true].map((withCockpit) => sectionTitles(withTom, withCockpit).tree))),
]

/**
 * Aufbereitung für Vorschau und Druck: Große Abschnitte beginnen auf einer neuen Seite, ein breites
 * Organigramm wird kleiner gesetzt, und für Notizen stehen Schreiblinien bereit.
 */
function decorateDocument(html: string): string {
  let result = html
    .replace(/<pre><code[^>]*>([\s\S]*?)<\/code><\/pre>/g, (block, code: string) => {
      const longest = Math.max(...code.split('\n').map((line) => line.replace(/&(?:[a-z]+|#\d+);/g, '_').length))
      return longest > LONG_LINE ? block.replace('<pre>', '<pre class="long-lines">') : block
    })
    .replace(NOTES_PLACEHOLDER, NOTES_BLOCK)
  // Mit TOM- und Cockpit-Abschnitt trägt das Organigramm die Nummer 8 bzw. 9.
  for (const title of [SECTION_TITLES.consent, ...TREE_TITLES]) {
    result = result.replace(`<h2>${escapeHtml(title)}</h2>`, `<h2 class="page-break">${escapeHtml(title)}</h2>`)
  }
  return result
}

/** Wandelt die Beschlussvorlage (Markdown, mit oder ohne Frontmatter) in HTML um. */
export function renderMarkdownHtml(markdown: string, mode: HtmlMode): string {
  const html = markCockpitNotices(MARKED[mode].parse(stripFrontmatter(markdown), { async: false }))
  return mode === 'email' ? applyEmailStyles(html) : decorateDocument(html)
}

/** Vollständiges HTML-Dokument für E-Mail-Entwurf und Zwischenablage. */
export function buildEmailHtml(markdown: string, title: string): string {
  return [
    '<!DOCTYPE html>',
    '<html lang="de">',
    '<head>',
    '<meta charset="utf-8">',
    `<title>${escapeHtml(title)}</title>`,
    '</head>',
    `<body style="${EMAIL_BODY_STYLE}">`,
    renderMarkdownHtml(markdown, 'email') + '</body>',
    '</html>',
    '',
  ].join('\n')
}
