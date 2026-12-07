/** Versionsangabe der App, wie sie `src/version.ts` liefert. */
export interface BuildInfo {
  /** z. B. `v1.0.3` */
  readonly version: string
  /** Zeitpunkt des Commits, lokal als `TT.MM.JJJJ HH:mm` */
  readonly builtAt: string
  /** Kurze Anmerkung zur Fassung; erscheint im Tooltip */
  readonly note: string
}

/** Anzeige im Badge, z. B. `v1.0.3 · 07.12.2026 12:15`. */
export function buildLabel(info: BuildInfo): string {
  return `${info.version} · ${info.builtAt}`
}

/** Text für die Zwischenablage, den man in eine Fehlermeldung oder E-Mail einfügt. */
export function buildCopyText(info: BuildInfo): string {
  return `BR-OrgBoard ${info.version} (${info.builtAt})`
}
