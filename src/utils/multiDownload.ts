/** Pause zwischen mehreren Downloads in Millisekunden: Sonst verschlucken Browser Dateien oder fragen je Datei nach. */
export const DOWNLOAD_GAP = 300

/** Wartet die angegebene Zeit. */
export const pause = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds))

/** Beim Laden mehrerer Dateien ist eine fehlgeschlagen; `done` nennt die Dateien, die schon geladen sind. */
export class DownloadFailure extends Error {
  readonly done: readonly string[]

  constructor(done: readonly string[], cause: unknown) {
    super(cause instanceof Error ? cause.message : 'Der Download ist fehlgeschlagen.', { cause })
    this.name = 'DownloadFailure'
    this.done = done
  }
}
