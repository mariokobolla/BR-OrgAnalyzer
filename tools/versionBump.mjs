// Logik zum Hochzählen der Version in src/version.ts. Genutzt von tools/bump-version.mjs und den Tests.
import { readFileSync, writeFileSync } from 'node:fs'

// Am Zeilenanfang verankert, damit ein Treffer im Kommentar der Datei ausgeschlossen ist.
const VERSION_LINE = /^([ \t]*version:[ \t]*)(['"])v(\d+)\.(\d+)\.(\d+)\2/m
const BUILT_AT_LINE = /^([ \t]*builtAt:[ \t]*)(['"])[^'"\r\n]*\2/m

const pad = (value) => String(value).padStart(2, '0')

/** Lokales Datum mit Uhrzeit als `TT.MM.JJJJ HH:mm`. */
export function formatBuiltAt(date) {
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/**
 * Zählt in `source` (dem Inhalt von src/version.ts) die Patch-Version um 1 hoch und setzt `builtAt`.
 * Alles andere bleibt unverändert, auch die Zeilenumbrüche (CRLF oder LF) und die Anführungszeichen.
 * @param {string} source
 * @param {Date} [now]
 * @returns {{ source: string, from: string, to: string, builtAt: string }}
 */
export function bumpVersionSource(source, now = new Date()) {
  const found = VERSION_LINE.exec(source)
  if (!found) throw new Error('Die Zeile version: "vX.Y.Z" wurde nicht gefunden.')
  if (!BUILT_AT_LINE.test(source)) throw new Error('Die Zeile builtAt: "..." wurde nicht gefunden.')

  const [, , , major, minor, patch] = found
  const from = `v${major}.${minor}.${patch}`
  const to = `v${major}.${minor}.${Number(patch) + 1}`
  const builtAt = formatBuiltAt(now)

  const next = source
    .replace(VERSION_LINE, (_line, prefix, quote) => `${prefix}${quote}${to}${quote}`)
    .replace(BUILT_AT_LINE, (_line, prefix, quote) => `${prefix}${quote}${builtAt}${quote}`)
  return { source: next, from, to, builtAt }
}

/**
 * Liest `file`, zählt die Version hoch und schreibt die Datei zurück; bei `dry` bleibt sie unberührt.
 * @param {string} file
 * @param {{ dry?: boolean, now?: Date }} [options]
 */
export function bumpVersionFile(file, { dry = false, now = new Date() } = {}) {
  const result = bumpVersionSource(readFileSync(file, 'utf8'), now)
  if (!dry) writeFileSync(file, result.source, 'utf8')
  return result
}
