/**
 * Versionsangabe der App. Der Pre-Commit-Hook (`.githooks/pre-commit`) zählt `version` bei jedem Commit hoch und setzt
 * `builtAt` auf den Zeitpunkt des Commits. Für einen größeren Sprung die Datei von Hand ändern und mit `git add` stagen;
 * dann bleibt sie unangetastet. Das Skript `tools/bump-version.mjs` sucht genau die Zeilen `version:` und `builtAt:`.
 */
export const APP_BUILD_INFO = {
  version: 'v1.0.3',
  builtAt: '07.12.2026 22:14',
  note: 'Initiale Versionierung',
} as const
