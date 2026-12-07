import { strFromU8, strToU8, zipSync, type Zippable } from 'fflate'
import { describe, expect, it } from 'vitest'
import { ZipReadError, openZip } from './zipRead.ts'

/** Ein Archiv aus Textteilen; `stored` ablegt Teile unkomprimiert (so lassen sich ihre Bytes in der Datei wiederfinden). */
function zipOf(files: Record<string, string | Uint8Array>, stored: readonly string[] = []): Uint8Array {
  const entries: Zippable = {}
  for (const [name, content] of Object.entries(files)) {
    const data = typeof content === 'string' ? strToU8(content) : content
    entries[name] = [data, { level: stored.includes(name) ? 0 : 6 }]
  }
  return zipSync(entries)
}

/** Ein Blob, der mitschreibt, welche Bereiche der Datei gelesen werden. */
function spyBlob(bytes: Uint8Array) {
  const blob = new Blob([bytes as BlobPart])
  const reads: [number, number][] = []
  const spy = {
    size: blob.size,
    slice(start?: number, end?: number) {
      reads.push([start ?? 0, end ?? blob.size])
      return blob.slice(start, end)
    },
  }
  return { blob: spy as unknown as Blob, reads }
}

const blobOf = (bytes: Uint8Array) => new Blob([bytes as BlobPart])

function indexOfBytes(haystack: Uint8Array, needle: Uint8Array): number {
  outer: for (let start = 0; start <= haystack.length - needle.length; start++) {
    for (let offset = 0; offset < needle.length; offset++) if (haystack[start + offset] !== needle[offset]) continue outer
    return start
  }
  return -1
}

/** Positionen der Einträge im Inhaltsverzeichnis (Signatur PK\x01\x02), in der Reihenfolge der Datei. */
function directoryEntries(bytes: Uint8Array): number[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const positions: number[] = []
  for (let index = 0; index + 4 <= bytes.length; index++) if (view.getUint32(index, true) === 0x02014b50) positions.push(index)
  return positions
}

const endRecordOf = (bytes: Uint8Array) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let index = bytes.length - 22; index >= 0; index--) if (view.getUint32(index, true) === 0x06054b50) return index
  throw new Error('kein Ende-Eintrag')
}

describe('openZip: Lesen einzelner Teile', () => {
  const text = 'Prüfung der Größe, Schrift und Farbe. '.repeat(50)
  const archive = zipOf({ 'a/Text.xml': text, 'a/leer.txt': '', 'b/gespeichert.txt': 'unkomprimiert' }, ['b/gespeichert.txt'])

  it('liest komprimierte und gespeicherte Teile, auch mit Umlauten', async () => {
    const zip = await openZip(blobOf(archive))
    expect(await zip.readText('a/Text.xml')).toBe(text)
    expect(await zip.readText('b/gespeichert.txt')).toBe('unkomprimiert')
    expect(await zip.readText('a/leer.txt')).toBe('')
  })

  it('kennt alle Einträge und liefert null für einen fehlenden Teil', async () => {
    const zip = await openZip(blobOf(archive))
    expect([...zip.entries.keys()].sort()).toEqual(['a/Text.xml', 'a/leer.txt', 'b/gespeichert.txt'])
    expect(await zip.read('gibt/es/nicht.xml')).toBeNull()
  })

  it('findet einen Teil unabhängig von der Groß- und Kleinschreibung', async () => {
    const zip = await openZip(blobOf(archive))
    expect(await zip.readText('A/TEXT.XML')).toBe(text)
  })

  it('liest bei „Verzeichnis-Einträgen“ (Name endet auf „/“) nichts', async () => {
    const zip = await openZip(blobOf(zipOf({ 'ordner/': new Uint8Array(0), 'ordner/x.txt': 'x' })))
    expect(await zip.read('ordner/')).toBeNull()
    expect(await zip.readText('ordner/x.txt')).toBe('x')
  })

  it('liest ein Archiv, das kleiner ist als der erste Lesezugriff, mit einem einzigen Zugriff auf das Verzeichnis', async () => {
    const { blob, reads } = spyBlob(archive)
    const zip = await openZip(blob)
    expect(reads).toEqual([[0, archive.length]])
    expect(await zip.readText('b/gespeichert.txt')).toBe('unkomprimiert')
  })
})

describe('openZip: nur das Nötige wird gelesen', () => {
  // Ein großer, unkomprimierter Medienteil und zwei Teile mit Markierungen, die nie gelesen werden dürfen. Die Füllteile machen
  // das Inhaltsverzeichnis größer als die Sonde am Dateiende, so wie bei einer echten Präsentation.
  const big = new Uint8Array(600 * 1024).map((_, index) => (index * 37 + 11) % 251)
  const marker = strToU8('GEHEIMER-INHALT-NICHT-LESEN')
  const otherMarker = strToU8('ANDERER-GEHEIMER-INHALT')
  const fillers = Object.fromEntries(Array.from({ length: 40 }, (_, index) => [`ppt/slides/folie-mit-langem-namen-${index}.xml`, `<s${index}/>`]))
  const files = {
    'ppt/presentation.xml': '<presentation/>',
    ...fillers,
    'ppt/media/bild.bin': big,
    'docProps/custom.xml': marker,
    'customXml/item1.xml': otherMarker,
    'ppt/slideLayouts/a.xml': '<a/>',
    'ppt/slideLayouts/b.xml': '<b/>',
  }
  const archive = zipOf(files, ['ppt/media/bild.bin', 'docProps/custom.xml', 'customXml/item1.xml'])
  const secret = indexOfBytes(archive, marker)
  const other = indexOfBytes(archive, otherMarker)
  const media = indexOfBytes(archive, big.subarray(1000, 1100))
  const covered = (reads: readonly [number, number][], position: number) => reads.some(([start, end]) => position >= start && position < end)

  it('liest für einen kleinen Teil nur Verzeichnis und Teil, nicht das Medium und nicht die Dokumenteigenschaften', async () => {
    const { blob, reads } = spyBlob(archive)
    const zip = await openZip(blob)
    expect(await zip.readText('ppt/presentation.xml')).toBe('<presentation/>')
    expect(secret).toBeGreaterThan(0)
    expect(covered(reads, secret), 'docProps/custom.xml gelesen').toBe(false)
    expect(covered(reads, other), 'customXml/item1.xml gelesen').toBe(false)
    expect(covered(reads, media), 'Medium gelesen').toBe(false)
    expect(reads.reduce((sum, [start, end]) => sum + end - start, 0)).toBeLessThan(archive.length / 20)
  })

  it('holt unmittelbar benachbarte Teile mit prefetch in einem Zugriff; danach braucht ein Lesen keinen weiteren', async () => {
    const { blob, reads } = spyBlob(archive)
    const zip = await openZip(blob)
    const before = reads.length
    await zip.prefetch(['ppt/slideLayouts/a.xml', 'ppt/slideLayouts/b.xml', 'gibt/es/nicht.xml'])
    expect(reads.length - before).toBe(1)
    expect(await zip.readText('ppt/slideLayouts/a.xml')).toBe('<a/>')
    expect(await zip.readText('ppt/slideLayouts/b.xml')).toBe('<b/>')
    expect(reads.length - before).toBe(1)
  })

  it('liest beim prefetch nie, was zwischen zwei Teilen steht, auch wenn die Lücke klein ist', async () => {
    const { blob, reads } = spyBlob(archive)
    const zip = await openZip(blob)
    const before = reads.length
    // Zwischen custom.xml und a.xml steht item1.xml (nur wenige Byte): Es darf nicht mitgelesen werden.
    await zip.prefetch(['docProps/custom.xml', 'ppt/slideLayouts/a.xml'])
    expect(reads.length - before).toBe(2)
    expect(covered(reads, other), 'customXml/item1.xml gelesen').toBe(false)
    expect(await zip.readText('ppt/slideLayouts/a.xml')).toBe('<a/>')
    expect(strFromU8((await zip.read('docProps/custom.xml')) ?? new Uint8Array(0))).toBe('GEHEIMER-INHALT-NICHT-LESEN')
  })

  it('trennt weit auseinanderliegende Teile in getrennte Zugriffe, statt dazwischen das Medium zu lesen', async () => {
    const { blob, reads } = spyBlob(archive)
    const zip = await openZip(blob)
    const before = reads.length
    await zip.prefetch(['ppt/presentation.xml', 'docProps/custom.xml'])
    expect(reads.length - before).toBe(2)
    expect(covered(reads, media)).toBe(false)
  })

  it('findet den Ende-Eintrag auch hinter einem langen Kommentar', async () => {
    const plain = zipOf({ 'a.xml': '<a/>', 'b.xml': '<b/>' })
    const comment = new Uint8Array(3000).fill(0x20)
    const withComment = new Uint8Array(plain.length + comment.length)
    withComment.set(plain)
    withComment.set(comment, plain.length)
    new DataView(withComment.buffer).setUint16(endRecordOf(plain) + 20, comment.length, true)
    const zip = await openZip(blobOf(withComment))
    expect(await zip.readText('b.xml')).toBe('<b/>')
  })
})

describe('openZip: fehlerhafte und manipulierte Archive', () => {
  const good = zipOf({ 'a.xml': '<a>Text Text Text Text Text Text</a>', 'b.xml': 'zweiter Teil' })

  it('weist eine Datei ab, die kein ZIP ist', async () => {
    await expect(openZip(blobOf(strToU8('Das ist keine Präsentation, nur ein Text von ausreichender Länge.')))).rejects.toThrow(ZipReadError)
    await expect(openZip(blobOf(new Uint8Array(5)))).rejects.toThrow(/kein ZIP-Archiv/)
    await expect(openZip(blobOf(new Uint8Array(0)))).rejects.toThrow(ZipReadError)
  })

  it('weist ein abgeschnittenes Archiv ab', async () => {
    await expect(openZip(blobOf(good.subarray(0, good.length - 30)))).rejects.toThrow(ZipReadError)
  })

  it('meldet ein Inhaltsverzeichnis, das über das Dateiende zeigt, als beschädigt', async () => {
    const broken = good.slice()
    const view = new DataView(broken.buffer)
    view.setUint32(endRecordOf(broken) + 16, broken.length - 5, true)
    await expect(openZip(blobOf(broken))).rejects.toThrow(/beschädigt/)
  })

  it('meldet ein zerstörtes Eintragsverzeichnis als beschädigt', async () => {
    const broken = good.slice()
    broken[directoryEntries(broken)[0]] = 0x58
    await expect(openZip(blobOf(broken))).rejects.toThrow(/beschädigt/)
  })

  it('weist ZIP64 mit einer klaren Meldung ab (Kennung im Ende-Eintrag und Verweis darauf)', async () => {
    const end = endRecordOf(good)
    const flagged = good.slice()
    new DataView(flagged.buffer).setUint16(end + 10, 0xffff, true)
    await expect(openZip(blobOf(flagged))).rejects.toThrow(/ZIP64/)

    const locator = new Uint8Array(20)
    new DataView(locator.buffer).setUint32(0, 0x07064b50, true)
    const withLocator = new Uint8Array(good.length + 20)
    withLocator.set(good.subarray(0, end), 0)
    withLocator.set(locator, end)
    withLocator.set(good.subarray(end), end + 20)
    await expect(openZip(blobOf(withLocator))).rejects.toThrow(/ZIP64/)
  })

  it('meldet einen einzelnen ZIP64-Teil erst beim Lesen und liest die anderen weiter', async () => {
    const patched = good.slice()
    const [first] = directoryEntries(patched)
    new DataView(patched.buffer).setUint32(first + 20, 0xffffffff, true)
    const zip = await openZip(blobOf(patched))
    await expect(zip.read('a.xml')).rejects.toThrow(/ZIP64/)
    expect(await zip.readText('b.xml')).toBe('zweiter Teil')
  })

  it('verweigert einen verschlüsselten Teil', async () => {
    const patched = good.slice()
    const [first] = directoryEntries(patched)
    new DataView(patched.buffer).setUint16(first + 8, 0x1, true)
    const zip = await openZip(blobOf(patched))
    await expect(zip.read('a.xml')).rejects.toThrow(/verschlüsselt/)
  })

  it('verweigert ein unbekanntes Komprimierungsverfahren', async () => {
    const patched = good.slice()
    const [first] = directoryEntries(patched)
    new DataView(patched.buffer).setUint16(first + 10, 9, true)
    const zip = await openZip(blobOf(patched))
    await expect(zip.read('a.xml')).rejects.toThrow(/Komprimierungsverfahren/)
  })

  it('erkennt beschädigte Deflate-Daten', async () => {
    // Zufälliger Text, damit die komprimierten Daten länger sind als die Beschädigung.
    let seed = 12345
    const noisy = Array.from({ length: 600 }, () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      return String.fromCharCode(33 + (seed >> 8) % 90)
    }).join('')
    const patched = zipOf({ 'a.xml': noisy })
    const dataStart = 30 + 'a.xml'.length
    for (let index = dataStart + 10; index < dataStart + 40; index++) patched[index] = 0xff
    const zip = await openZip(blobOf(patched))
    await expect(zip.read('a.xml')).rejects.toThrow(ZipReadError)
  })

  it('bricht ab, wenn ein Teil mehr Daten ergibt, als das Verzeichnis angibt (ZIP-Bombe)', async () => {
    const bomb = zipOf({ 'a.xml': 'x'.repeat(100_000) })
    const [first] = directoryEntries(bomb)
    new DataView(bomb.buffer).setUint32(first + 24, 50, true)
    const zip = await openZip(blobOf(bomb))
    await expect(zip.read('a.xml')).rejects.toThrow(/größer als angegeben/)
  })

  it('verweigert Teile über der Grenze je Teil und über der Grenze für alles Gelesene', async () => {
    const archive = zipOf({ 'a.xml': 'a'.repeat(3000), 'b.xml': 'b'.repeat(3000) })
    const small = await openZip(blobOf(archive), { maxPartBytes: 1000 })
    await expect(small.read('a.xml')).rejects.toThrow(/unplausibel groß/)

    const total = await openZip(blobOf(archive), { maxTotalBytes: 4000 })
    expect((await total.read('a.xml'))?.length).toBe(3000)
    await expect(total.read('b.xml')).rejects.toThrow(/zu viele Daten/)
  })

  it('verweigert ein Verzeichnis mit unplausibel vielen Einträgen', async () => {
    await expect(openZip(blobOf(good), { maxEntries: 1 })).rejects.toThrow(/unplausibel viele/)
  })

  it('meldet Fehler beim Lesen der Datei als ZipReadError', async () => {
    const failing = { size: good.length, slice: () => ({ arrayBuffer: () => Promise.reject(new Error('Zugriff verweigert')) }) } as unknown as Blob
    await expect(openZip(failing)).rejects.toThrow(/lässt sich nicht lesen/)
  })

  it('liest mit den Byte-Daten genau das, was geschrieben wurde', async () => {
    const payload = new Uint8Array(4096).map((_, index) => (index * 7) % 256)
    const zip = await openZip(blobOf(zipOf({ 'x.bin': payload })))
    const result = await zip.read('x.bin')
    expect(result).not.toBeNull()
    expect(Array.from(result ?? [])).toEqual(Array.from(payload))
    expect(strFromU8(strToU8('ok'))).toBe('ok')
  })
})
