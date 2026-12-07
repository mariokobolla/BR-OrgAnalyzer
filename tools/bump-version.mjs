// Zählt die Patch-Version in src/version.ts um 1 hoch und setzt den Zeitstempel (builtAt).
// Aufruf: node tools/bump-version.mjs [--dry]     --dry zeigt nur die Vorschau und schreibt nichts.
// Die Ausgabe bleibt ASCII, damit sie in jeder Konsole lesbar ist, auch aus dem Pre-Commit-Hook.
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bumpVersionFile } from './versionBump.mjs'

const options = process.argv.slice(2)
const unknown = options.filter((option) => option !== '--dry')
if (unknown.length > 0) {
  console.error(`bump-version: unbekannte Option ${unknown.join(' ')} (erlaubt ist nur --dry)`)
  process.exit(2)
}
const dry = options.includes('--dry')

try {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const { from, to, builtAt } = bumpVersionFile(join(root, 'src', 'version.ts'), { dry })
  console.log(`${dry ? 'Vorschau, nichts geschrieben' : 'Version hochgezaehlt'}: ${from} -> ${to} (${builtAt})`)
} catch (error) {
  console.error(`bump-version: ${error instanceof Error ? error.message : error}`)
  process.exit(1)
}
