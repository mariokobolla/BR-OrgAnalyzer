import { TEXTS } from '../i18n/areas/transfer.ts'
import type { Locale } from '../i18n/locale.ts'

/**
 * Lesender Zugriff auf einzelne Teile eines ZIP-Archivs (PowerPoint-Dateien sind ZIP-Archive), ohne das Archiv zu laden: Der
 * Reader liest nur das Inhaltsverzeichnis am Ende und dann gezielt die angeforderten Teile (`Blob.slice`). Bei einer 30 MB
 * großen Vorlage sind das wenige hundert Kilobyte, auch von einem Netzlaufwerk. Entpackt wird im Arbeitsspeicher mit dem
 * `DecompressionStream` des Browsers („deflate-raw“); es gibt keine zusätzliche Bibliothek.
 *
 * Grenzen: Kein ZIP64, keine Verschlüsselung, nur die Verfahren „gespeichert“ und „Deflate“. Jeder Fehler ist ein
 * `ZipReadError` mit einer Meldung, die der Anwender lesen kann. Gegen manipulierte Archive schützen Obergrenzen für die Zahl
 * der Einträge, die Größe des Verzeichnisses, eines Teils und aller gelesenen Teile.
 *
 * Die Meldung (`message`) ist deutsch. Der Fehler trägt zusätzlich eine Kennung (`code`) und die Angaben, die die Meldung
 * einbettet (`params`): Daraus bildet `designErrorMessage` (pptxTheme.ts) den Text in der Sprache der Oberfläche. Alle Texte
 * stehen im Wörterbuch (Bereich „transfer“, `design.errors.zip`); die deutsche Meldung entsteht aus demselben Eintrag.
 */

type ZipTexts = (typeof TEXTS)['de']['design']['errors']['zip']

/** Kennung einer Fehlermeldung des Archiv-Lesers (Schlüssel im Wörterbuch) */
export type ZipErrorCode = keyof ZipTexts

/** Die Angaben, die der Text einer Kennung einbettet: seine Parameter im Wörterbuch (bei den meisten keine) */
type ZipErrorParams<C extends ZipErrorCode> = ZipTexts[C] extends (...args: infer P extends (string | number)[]) => string ? P : []

export class ZipReadError extends Error {
  /** Kennung der Meldung; fehlt bei einem Fehler mit frei formuliertem Text */
  readonly code: ZipErrorCode | undefined
  /** Angaben, die die Meldung einbettet (Kennung des Verfahrens, Name des Teils) */
  readonly params: readonly (string | number)[]
  constructor(message: string, code?: ZipErrorCode, params: readonly (string | number)[] = []) {
    super(message)
    this.name = 'ZipReadError'
    this.code = code
    this.params = params
  }
}

/** Der Text zu einer Kennung samt Angaben in der Sprache `locale`. */
export function zipErrorText(code: ZipErrorCode, params: readonly (string | number)[], locale: Locale): string {
  const entry = TEXTS[locale].design.errors.zip[code] as string | ((...args: (string | number)[]) => string)
  return typeof entry === 'function' ? entry(...params) : entry
}

/** Der Fehler zu einer Kennung; seine Meldung ist der deutsche Text. */
export function zipError<C extends ZipErrorCode>(code: C, ...params: ZipErrorParams<C>): ZipReadError {
  return new ZipReadError(zipErrorText(code, params, 'de'), code, params)
}

export interface ZipLimits {
  /** Höchstzahl der Einträge im Inhaltsverzeichnis */
  maxEntries: number
  /** Größe des Inhaltsverzeichnisses in Byte */
  maxDirectoryBytes: number
  /** Entpackte Größe eines einzelnen Teils in Byte */
  maxPartBytes: number
  /** Entpackte Größe aller Teile, die ein Archiv-Objekt liest, in Byte */
  maxTotalBytes: number
}

export const DEFAULT_ZIP_LIMITS: ZipLimits = {
  maxEntries: 50_000,
  maxDirectoryBytes: 16 * 1024 * 1024,
  maxPartBytes: 8 * 1024 * 1024,
  maxTotalBytes: 64 * 1024 * 1024,
}

export interface ZipEntry {
  name: string
  /** 0 = gespeichert, 8 = Deflate */
  method: number
  compressedSize: number
  size: number
  /** Position des lokalen Dateikopfs im Archiv */
  offset: number
  encrypted: boolean
  /** Größen oder Position stehen in einem ZIP64-Zusatzfeld; solche Teile lassen sich nicht lesen */
  zip64: boolean
  /** Länge von Name und Zusatzfeld im Inhaltsverzeichnis; der lokale Kopf hat meist dieselben Längen */
  nameLength: number
  extraLength: number
}

export interface ZipArchive {
  /** Alle Einträge des Inhaltsverzeichnisses nach Namen (Verzeichnisse mit „/“ am Ende eingeschlossen) */
  readonly entries: ReadonlyMap<string, ZipEntry>
  /**
   * Lädt die Teile vorab. Auf einem Netzlaufwerk kostet jeder Zugriff Zeit, auch wenn er wenig Daten holt; deshalb fasst
   * `prefetch` Teile, die in der Datei unmittelbar nebeneinanderliegen, in einem Zugriff zusammen und holt getrennte Gruppen
   * gleichzeitig. Es liest nie etwas dazwischen: Kein Teil, der nicht angefordert wurde, wird gelesen, auch nicht seine Bytes.
   * Ein späteres `read` dieser Teile kommt aus dem Speicher. Unbekannte Namen werden übergangen.
   */
  prefetch(names: readonly string[]): Promise<void>
  /** Entpackter Inhalt eines Teils; `null`, wenn das Archiv ihn nicht enthält. Groß-/Kleinschreibung ist egal. */
  read(name: string): Promise<Uint8Array | null>
  readText(name: string): Promise<string | null>
}

const SIGNATURE_END = 0x06054b50
const SIGNATURE_ZIP64_LOCATOR = 0x07064b50
const SIGNATURE_DIRECTORY = 0x02014b50
const SIGNATURE_LOCAL = 0x04034b50
const END_RECORD_SIZE = 22
/** Der Kommentar am Ende darf bis zu 65535 Byte lang sein. */
const MAX_TAIL = END_RECORD_SIZE + 0xffff
/**
 * Der erste Zugriff holt nur so viel vom Ende der Datei, dass der Ende-Eintrag darin liegt (meist ohne Kommentar: 22 Byte).
 * Mehr wäre Zufall, denn vor dem Inhaltsverzeichnis stehen die Daten der letzten Teile, und die gehen nichts an.
 */
const PROBE = 1024
const DIRECTORY_ENTRY_SIZE = 46
const LOCAL_HEADER_SIZE = 30
const ZIP64_MARK = 0xffffffff
/** Ein zusammengefasster Zugriff holt höchstens so viele Byte; Gruppen darüber bleiben einzelne Zugriffe. */
const MAX_MERGED = 12 * 1024 * 1024

const METHOD_STORED = 0
const METHOD_DEFLATE = 8

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}

/** Liest den Bereich [start, end) des Blobs. */
async function readRange(blob: Blob, start: number, end: number): Promise<Uint8Array> {
  if (end <= start) return new Uint8Array(0)
  try {
    return new Uint8Array(await blob.slice(start, end).arrayBuffer())
  } catch {
    throw zipError('unreadable')
  }
}

/** Entpackt Deflate-Daten ohne Kopf („raw“) und bricht ab, sobald mehr als `limit` Byte herauskommen (Schutz vor ZIP-Bomben). */
async function inflateRaw(data: Uint8Array, limit: number): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw zipError('noStream')
  const input = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      controller.enqueue(new Uint8Array(data))
      controller.close()
    },
  })
  const reader = input.pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      if (total > limit) {
        await reader.cancel().catch(() => undefined)
        throw zipError('partLarger')
      }
      chunks.push(value)
    }
  } catch (error) {
    if (error instanceof ZipReadError) throw error
    throw zipError('broken')
  }
  const result = new Uint8Array(total)
  let position = 0
  for (const chunk of chunks) {
    result.set(chunk, position)
    position += chunk.length
  }
  return result
}

interface Directory {
  entries: Map<string, ZipEntry>
  /** Das Ende der Datei, das beim Suchen des Verzeichnisses schon gelesen wurde, samt seiner Position */
  tail: { start: number; bytes: Uint8Array }
}

/** Position des Ende-Eintrags im Ende der Datei; -1, wenn keiner darin liegt. */
function findEndRecord(tail: Uint8Array): number {
  const tailView = view(tail)
  for (let index = tail.length - END_RECORD_SIZE; index >= Math.max(0, tail.length - MAX_TAIL); index--) {
    // Ein Treffer zählt nur, wenn der Kommentar dahinter genau bis zum Ende der Datei reicht.
    if (tailView.getUint32(index, true) === SIGNATURE_END && index + END_RECORD_SIZE + tailView.getUint16(index + 20, true) === tail.length) {
      return index
    }
  }
  return -1
}

async function readDirectory(blob: Blob, limits: ZipLimits): Promise<Directory> {
  const size = blob.size
  if (size < END_RECORD_SIZE) throw zipError('notZip')
  let tailStart = Math.max(0, size - PROBE)
  let tail = await readRange(blob, tailStart, size)
  let end = findEndRecord(tail)
  if (end < 0 && tailStart > 0) {
    // Ein langer Kommentar am Ende: nur dann reicht die Sonde nicht.
    tailStart = Math.max(0, size - MAX_TAIL)
    tail = await readRange(blob, tailStart, size)
    end = findEndRecord(tail)
  }
  if (end < 0) throw zipError('notZip')
  const tailView = view(tail)

  if (end >= 20 && tailView.getUint32(end - 20, true) === SIGNATURE_ZIP64_LOCATOR) throw zipError('zip64')
  const total = tailView.getUint16(end + 10, true)
  const directorySize = tailView.getUint32(end + 12, true)
  const directoryOffset = tailView.getUint32(end + 16, true)
  if (total === 0xffff || directorySize === ZIP64_MARK || directoryOffset === ZIP64_MARK) throw zipError('zip64')
  if (total > limits.maxEntries) throw zipError('tooManyParts')
  if (directorySize > limits.maxDirectoryBytes) throw zipError('directoryTooLarge')
  if (directoryOffset + directorySize > size) throw zipError('broken')

  // Liegt das Verzeichnis ganz im schon gelesenen Ende, braucht es keinen zweiten Zugriff; sonst wird genau das Verzeichnis gelesen.
  const inTail = directoryOffset >= tailStart
  const directory = inTail
    ? tail.subarray(directoryOffset - tailStart, directoryOffset - tailStart + directorySize)
    : await readRange(blob, directoryOffset, directoryOffset + directorySize)
  if (directory.length !== directorySize) throw zipError('broken')
  const directoryView = view(directory)
  const decoder = new TextDecoder('utf-8')
  const entries = new Map<string, ZipEntry>()
  let position = 0
  for (let count = 0; count < total; count++) {
    if (position + DIRECTORY_ENTRY_SIZE > directory.length || directoryView.getUint32(position, true) !== SIGNATURE_DIRECTORY) {
      throw zipError('broken')
    }
    const flags = directoryView.getUint16(position + 8, true)
    const method = directoryView.getUint16(position + 10, true)
    const compressedSize = directoryView.getUint32(position + 20, true)
    const entrySize = directoryView.getUint32(position + 24, true)
    const nameLength = directoryView.getUint16(position + 28, true)
    const extraLength = directoryView.getUint16(position + 30, true)
    const commentLength = directoryView.getUint16(position + 32, true)
    const offset = directoryView.getUint32(position + 42, true)
    const next = position + DIRECTORY_ENTRY_SIZE + nameLength + extraLength + commentLength
    if (next > directory.length) throw zipError('broken')
    const name = decoder.decode(directory.subarray(position + DIRECTORY_ENTRY_SIZE, position + DIRECTORY_ENTRY_SIZE + nameLength))
    entries.set(name, {
      name,
      method,
      compressedSize,
      size: entrySize,
      offset,
      encrypted: (flags & 0x1) !== 0,
      zip64: compressedSize === ZIP64_MARK || entrySize === ZIP64_MARK || offset === ZIP64_MARK,
      nameLength,
      extraLength,
    })
    position = next
  }
  return { entries, tail: { start: tailStart, bytes: tail } }
}

/** Bereich der Datei, den ein Teil belegt: lokaler Kopf, Name, Zusatzfeld und Daten. */
function spanOf(entry: ZipEntry, fileSize: number): { start: number; end: number } {
  return {
    start: entry.offset,
    end: Math.min(fileSize, entry.offset + LOCAL_HEADER_SIZE + entry.nameLength + entry.extraLength + entry.compressedSize),
  }
}

/**
 * Öffnet ein ZIP-Archiv zum gezielten Lesen. Liest dazu nur das Inhaltsverzeichnis; die Teile folgen erst bei `read`.
 * @throws ZipReadError bei einer Datei, die kein lesbares ZIP-Archiv ist
 */
export async function openZip(blob: Blob, limits: Partial<ZipLimits> = {}): Promise<ZipArchive> {
  const effective: ZipLimits = { ...DEFAULT_ZIP_LIMITS, ...limits }
  const { entries, tail } = await readDirectory(blob, effective)
  const byLowerName = new Map<string, ZipEntry>()
  for (const entry of entries.values()) {
    const key = entry.name.toLowerCase()
    if (!byLowerName.has(key)) byLowerName.set(key, entry)
  }
  const lookup = (name: string) => entries.get(name) ?? byLowerName.get(name.toLowerCase())
  /** Die Einträge in der Reihenfolge, in der ihre Daten in der Datei stehen */
  const inFileOrder = [...entries.values()].filter((entry) => !entry.zip64).sort((a, b) => a.offset - b.offset)
  /** Bereiche, die schon im Speicher liegen (das Ende der Datei und alles, was `prefetch` geholt hat) */
  const cache: { start: number; bytes: Uint8Array }[] = [tail]
  const isCached = (start: number, end: number) => cache.some((hit) => start >= hit.start && end <= hit.start + hit.bytes.length)
  let totalRead = 0

  /** Der Bereich [start, end): aus dem Speicher, wenn er ganz darin liegt, sonst aus der Datei. */
  const fetchRange = async (start: number, end: number): Promise<Uint8Array> => {
    const upper = Math.min(end, blob.size)
    for (const hit of cache) {
      if (start >= hit.start && upper <= hit.start + hit.bytes.length) return hit.bytes.subarray(start - hit.start, upper - hit.start)
    }
    return readRange(blob, start, upper)
  }

  const prefetch = async (names: readonly string[]): Promise<void> => {
    const wanted = new Set<ZipEntry>()
    for (const name of names) {
      const entry = lookup(name)
      if (entry && !entry.zip64 && !entry.encrypted && !entry.name.endsWith('/')) wanted.add(entry)
    }
    // Gruppen: gewünschte Teile, zwischen denen in der Datei kein anderer Teil steht.
    const groups: ZipEntry[][] = []
    let current: ZipEntry[] = []
    for (const entry of inFileOrder) {
      const span = spanOf(entry, blob.size)
      if (wanted.has(entry) && !isCached(span.start, span.end)) {
        current.push(entry)
      } else if (current.length > 0) {
        groups.push(current)
        current = []
      }
    }
    if (current.length > 0) groups.push(current)

    await Promise.all(
      groups.map(async (group) => {
        const start = spanOf(group[0], blob.size).start
        const end = spanOf(group[group.length - 1], blob.size).end
        if (end - start > MAX_MERGED) return
        cache.push({ start, bytes: await readRange(blob, start, end) })
      }),
    )
  }

  const read = async (name: string): Promise<Uint8Array | null> => {
    const entry = lookup(name)
    if (!entry || entry.name.endsWith('/')) return null
    if (entry.encrypted) throw zipError('encrypted')
    if (entry.zip64) throw zipError('zip64')
    if (entry.method !== METHOD_STORED && entry.method !== METHOD_DEFLATE) throw zipError('compression', entry.method)
    if (entry.size > effective.maxPartBytes) throw zipError('partTooLarge', entry.name)
    if (totalRead + entry.size > effective.maxTotalBytes) throw zipError('tooMuchData')

    // Kopf und Daten in einem Zugriff; nur bei einem längeren Zusatzfeld im lokalen Kopf als im Verzeichnis folgt ein zweiter.
    const span = spanOf(entry, blob.size)
    const chunk = await fetchRange(span.start, span.end)
    if (chunk.length < LOCAL_HEADER_SIZE || view(chunk).getUint32(0, true) !== SIGNATURE_LOCAL) throw zipError('broken')
    const chunkView = view(chunk)
    const dataOffset = LOCAL_HEADER_SIZE + chunkView.getUint16(26, true) + chunkView.getUint16(28, true)
    if (entry.offset + dataOffset + entry.compressedSize > blob.size) throw zipError('broken')
    const raw =
      dataOffset + entry.compressedSize <= chunk.length
        ? chunk.subarray(dataOffset, dataOffset + entry.compressedSize)
        : await fetchRange(entry.offset + dataOffset, entry.offset + dataOffset + entry.compressedSize)
    if (raw.length !== entry.compressedSize) throw zipError('broken')

    const data = entry.method === METHOD_STORED ? raw : await inflateRaw(raw, entry.size)
    if (data.length !== entry.size) throw zipError('broken')
    totalRead += data.length
    return data
  }

  return {
    entries,
    prefetch,
    read,
    async readText(name) {
      const data = await read(name)
      return data === null ? null : new TextDecoder('utf-8').decode(data)
    },
  }
}
