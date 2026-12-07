import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { bumpVersionFile, bumpVersionSource, formatBuiltAt } from './versionBump.mjs'

const LINES = [
  '/**',
  " * Beispiel im Kommentar: version: 'v9.9.9' und builtAt: 'x' bleiben unberührt.",
  ' */',
  'export const APP_BUILD_INFO = {',
  "  version: 'v1.0.9',",
  "  builtAt: '01.01.2026 00:00',",
  "  note: 'Test',",
  '} as const',
  '',
]
const NOW = new Date(2026, 11, 7, 9, 5)

describe('formatBuiltAt', () => {
  it('liefert lokales Datum und Uhrzeit zweistellig als TT.MM.JJJJ HH:mm', () => {
    expect(formatBuiltAt(new Date(2026, 0, 5, 7, 3))).toBe('05.01.2026 07:03')
    expect(formatBuiltAt(NOW)).toBe('07.12.2026 09:05')
  })
})

describe('bumpVersionSource', () => {
  it('zählt die Patch-Version numerisch hoch und setzt builtAt; Kommentar und übrige Zeilen bleiben unverändert', () => {
    const result = bumpVersionSource(LINES.join('\n'), NOW)

    expect(result).toMatchObject({ from: 'v1.0.9', to: 'v1.0.10', builtAt: '07.12.2026 09:05' })
    expect(result.source).toBe(
      LINES.join('\n')
        .replace("version: 'v1.0.9'", "version: 'v1.0.10'")
        .replace("builtAt: '01.01.2026 00:00'", "builtAt: '07.12.2026 09:05'"),
    )
  })

  it('behält CRLF- und LF-Zeilenumbrüche sowie die Anführungszeichen bei', () => {
    const crlf = bumpVersionSource(LINES.join('\r\n'), NOW).source
    expect(crlf.match(/\n/g)).toHaveLength(LINES.length - 1)
    expect(crlf.match(/\r\n/g)).toHaveLength(LINES.length - 1)

    const lf = bumpVersionSource(LINES.join('\n'), NOW).source
    expect(lf).not.toContain('\r')

    const quoted = bumpVersionSource('  version: "v2.3.4",\n  builtAt: "alt",\n', NOW).source
    expect(quoted).toBe('  version: "v2.3.5",\n  builtAt: "07.12.2026 09:05",\n')
  })

  it('meldet fehlende Zeilen, statt etwas zu raten', () => {
    expect(() => bumpVersionSource("builtAt: 'x'", NOW)).toThrow('version')
    expect(() => bumpVersionSource("version: 'v1.0.0'", NOW)).toThrow('builtAt')
    expect(() => bumpVersionSource("version: '1.0.0',\nbuiltAt: 'x'", NOW)).toThrow('version')
  })
})

describe('bumpVersionFile', () => {
  const inTempFile = (run) => {
    const dir = mkdtempSync(join(tmpdir(), 'brorg-version-'))
    try {
      const file = join(dir, 'version.ts')
      writeFileSync(file, LINES.join('\r\n'), 'utf8')
      run(file)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it('schreibt die Datei zurück, bei dry aber nicht', () => {
    inTempFile((file) => {
      const dry = bumpVersionFile(file, { dry: true, now: NOW })
      expect(dry.to).toBe('v1.0.10')
      expect(readFileSync(file, 'utf8')).toBe(LINES.join('\r\n'))

      bumpVersionFile(file, { now: NOW })
      expect(readFileSync(file, 'utf8')).toContain("version: 'v1.0.10'")
    })
  })
})

describe('Kommandozeile tools/bump-version.mjs', () => {
  const cli = fileURLToPath(new URL('./bump-version.mjs', import.meta.url))
  const versionFile = fileURLToPath(new URL('../src/version.ts', import.meta.url))
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' })

  it('--dry zeigt nur die Vorschau und lässt src/version.ts unberührt', () => {
    const before = readFileSync(versionFile, 'utf8')
    const result = run('--dry')

    expect(result.status).toBe(0)
    expect(result.stdout).toMatch(/^Vorschau, nichts geschrieben: v\d+\.\d+\.\d+ -> v\d+\.\d+\.\d+ \(\d\d\.\d\d\.\d{4} \d\d:\d\d\)/)
    expect(readFileSync(versionFile, 'utf8')).toBe(before)
  })

  it('lehnt unbekannte Optionen ab, ohne zu schreiben', () => {
    const before = readFileSync(versionFile, 'utf8')
    const result = run('--drt')

    expect(result.status).toBe(2)
    expect(result.stderr).toContain('unbekannte Option')
    expect(readFileSync(versionFile, 'utf8')).toBe(before)
  })
})
