/**
 * Textbreiten für die Schrift der PowerPoint-Folien. PowerPoint bricht Text in einer Form selbst um, kürzt ihn aber nicht und
 * verkleinert ihn erst nach einer Bearbeitung („Text verkleinern“ wirkt beim Öffnen nicht). Damit ein Name nicht über die
 * Kachel hinausläuft, kürzt und bricht der Export den Text vorab mit den Zeichenbreiten der Schrift. Die Tabelle enthält die
 * Breiten von Calibri; Lato, die zweite hinterlegte Schrift, rechnet der Export mit einem Breitenfaktor darauf um.
 */

/** Zeichenbreiten von Calibri (normal, fett) in Tausendstel des Schriftgrads. */
const WIDTHS: Readonly<Record<string, readonly [normal: number, bold: number]>> = {
  ' ': [226, 226], '\u00A0': [226, 226], '!': [326, 326], '"': [401, 438], '#': [498, 498], '$': [507, 507], '%': [715, 729],
  '&': [682, 705], '\'': [221, 233], '(': [303, 312], ')': [303, 312], '*': [498, 498], '+': [498, 498],
  ',': [250, 258], '-': [306, 306], '.': [252, 267], '/': [386, 430], '0': [507, 507], '1': [507, 507],
  '2': [507, 507], '3': [507, 507], '4': [507, 507], '5': [507, 507], '6': [507, 507], '7': [507, 507],
  '8': [507, 507], '9': [507, 507], ':': [268, 276], ';': [268, 276], '<': [498, 498], '=': [498, 498],
  '>': [498, 498], '?': [463, 463], '@': [894, 898], 'A': [579, 606], 'B': [544, 561], 'C': [533, 529],
  'D': [615, 630], 'E': [488, 488], 'F': [459, 459], 'G': [631, 637], 'H': [623, 631], 'I': [252, 267],
  'J': [319, 331], 'K': [520, 547], 'L': [420, 423], 'M': [855, 874], 'N': [646, 659], 'O': [662, 676],
  'P': [517, 532], 'Q': [673, 686], 'R': [543, 563], 'S': [459, 473], 'T': [487, 495], 'U': [642, 653],
  'V': [567, 591], 'W': [890, 906], 'X': [519, 551], 'Y': [487, 520], 'Z': [468, 478], '[': [307, 325],
  '\\': [386, 430], ']': [307, 325], '^': [498, 498], '_': [498, 498], '`': [291, 300], 'a': [479, 494],
  'b': [525, 537], 'c': [423, 418], 'd': [525, 537], 'e': [498, 503], 'f': [305, 316], 'g': [471, 474],
  'h': [525, 537], 'i': [229, 246], 'j': [239, 255], 'k': [455, 480], 'l': [229, 246], 'm': [799, 813],
  'n': [525, 537], 'o': [527, 538], 'p': [525, 537], 'q': [525, 537], 'r': [349, 355], 's': [391, 399],
  't': [335, 347], 'u': [525, 537], 'v': [452, 473], 'w': [715, 745], 'x': [433, 459], 'y': [453, 474],
  'z': [395, 397], '{': [314, 344], '|': [460, 475], '}': [314, 344], '~': [498, 498], '§': [498, 498],
  '«': [512, 539], '°': [339, 342], '±': [498, 498], '²': [336, 338], '³': [334, 336], 'µ': [550, 563],
  '·': [252, 268], '»': [512, 539], '¼': [636, 658], '½': [671, 691], 'Ä': [579, 606], 'Å': [579, 606],
  'Ç': [533, 529], 'É': [488, 488], 'Ö': [662, 676], '×': [498, 498], 'Ü': [642, 653], 'ß': [527, 555],
  'à': [479, 494], 'á': [479, 494], 'â': [479, 494], 'ä': [479, 494], 'å': [479, 494], 'æ': [773, 775],
  'ç': [423, 418], 'è': [498, 503], 'é': [498, 503], 'ê': [498, 503], 'ë': [498, 503], 'í': [229, 246],
  'î': [229, 246], 'ï': [229, 246], 'ñ': [525, 537], 'ó': [527, 538], 'ô': [527, 538], 'ö': [527, 538],
  'ø': [529, 544], 'ú': [525, 537], 'û': [525, 537], 'ü': [525, 537], '–': [498, 498], '—': [905, 905],
  '‘': [250, 258], '’': [250, 258], '‚': [250, 258], '“': [418, 435], '”': [418, 435], '„': [418, 435],
  '•': [498, 498], '…': [690, 711], '€': [507, 507], '←': [905, 905], '→': [905, 905], '≤': [498, 498],
  '≥': [498, 498], '●': [604, 604], '‹': [339, 344], '›': [339, 344],
  // Weitere Buchstaben des Französischen (und anderer westeuropäischer Sprachen), mit Calibri gemessen: Akzente ändern die
  // Breite des Grundbuchstabens nicht; nur „Œ“ und „œ“ sind eigene Zeichen.
  'À': [579, 606], 'Á': [579, 606], 'Â': [579, 606], 'Ã': [579, 606], 'È': [488, 488], 'Ê': [488, 488], 'Ë': [488, 488],
  'Ì': [252, 267], 'Í': [252, 267], 'Î': [252, 267], 'Ï': [252, 267], 'Ñ': [646, 659], 'Ò': [662, 676], 'Ó': [662, 676],
  'Ô': [662, 676], 'Õ': [662, 676], 'Ù': [642, 653], 'Ú': [642, 653], 'Û': [642, 653], 'Ý': [487, 520], 'Ÿ': [487, 520],
  'ã': [479, 494], 'ì': [229, 246], 'ò': [527, 538], 'õ': [527, 538], 'ù': [525, 537], 'ý': [453, 474], 'ÿ': [453, 474],
  'Œ': [867, 874], 'œ': [850, 843],
}

/** Breite eines Zeichens, das die Tabelle nicht kennt: ein breiter Kleinbuchstabe. */
const FALLBACK_WIDTH: readonly [number, number] = [540, 560]

/** Schrift des Exports, wenn kein Design-Profil eine andere vorgibt, und Ersatz für jede Schrift ohne hinterlegte Maße. */
export const DEFAULT_FONT = 'Calibri'

/**
 * Breite einer Schrift im Verhältnis zu Calibri. Gemessen an deutschen Beispieltexten (Stellenbezeichnungen, Badges, Merkmale),
 * normal wie fett, und aufgerundet: Lato ist im Schnitt 8,3 %, höchstens 9,5 % breiter. Schriften ohne Eintrag ersetzt der
 * Export durch Calibri, denn nur dafür liegen die Zeichenbreiten vor.
 */
const FONT_WIDTH_FACTORS: Readonly<Record<string, { name: string; factor: number }>> = {
  calibri: { name: 'Calibri', factor: 1 },
  lato: { name: 'Lato', factor: 1.1 },
}

/** Wörter, die in Schriftnamen Strichstärke oder Stil benennen („Lato Heavy“, „Calibri Light“); die Breite bestimmt die Familie. */
const WEIGHT_WORDS = new Set([
  'thin', 'hairline', 'extralight', 'ultralight', 'light', 'regular', 'normal', 'book', 'roman', 'medium', 'demibold', 'semibold',
  'bold', 'extrabold', 'ultrabold', 'heavy', 'black', 'italic', 'oblique',
])

/** Familie ohne Strichstärke und Stil: „Lato Heavy“ → „Lato“, „Calibri Light“ → „Calibri“. */
export function fontFamilyOf(name: string): string {
  const words = name.replace(/[-_]/g, ' ').split(/\s+/).filter(Boolean)
  while (words.length > 1 && WEIGHT_WORDS.has(words[words.length - 1].toLowerCase())) words.pop()
  return words.join(' ')
}

export interface FontChoice {
  /** Name der Schrift in der Folie */
  fontFace: string
  /** Breite im Verhältnis zu Calibri */
  widthFactor: number
  /** Die verlangte Schrift ist durch Calibri ersetzt, weil für sie keine Maße vorliegen */
  substituted: boolean
}

/** Wählt die Schrift für den Export: die Familie der verlangten Schrift, wenn ihre Breite bekannt ist, sonst Calibri. */
export function resolveFont(name: string | null | undefined): FontChoice {
  const requested = (name ?? '').trim()
  const known = FONT_WIDTH_FACTORS[fontFamilyOf(requested).toLowerCase()]
  if (known) return { fontFace: known.name, widthFactor: known.factor, substituted: false }
  return { fontFace: DEFAULT_FONT, widthFactor: 1, substituted: requested !== '' }
}

const POINTS_PER_INCH = 72

/**
 * Anteil der Breite, den ein Text höchstens ausfüllt: PowerPoint setzt Text minimal anders als die Tabelle (Hinting,
 * Rundung), und eine Zeile soll nie an den Rand stoßen.
 */
const FILL = 0.97

const ELLIPSIS = '…'

/** Leerraum, an dem ein Text umbrochen werden darf: jedes Leerzeichen außer dem geschützten (z. B. in „60 %“). */
const BREAKING_SPACE = /[^\S\u00A0]+/

/** In XML nicht erlaubte bzw. unsichtbare Steuerzeichen (C0 und C1) und die Nichtzeichen U+FFFE und U+FFFF. */
function isControl(code: number): boolean {
  return code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0xfffe || code === 0xffff
}

/** Ersetzt Steuerzeichen (sie ergäben in einer Folie ungültiges XML) durch Leerraum und fasst Leerraum zusammen. */
export function cleanText(text: string): string {
  let result = ''
  for (const character of text) result += isControl(character.codePointAt(0) ?? 0) ? ' ' : character
  return result.replace(new RegExp(BREAKING_SPACE, 'g'), ' ').trim()
}

/** Breite des Textes in Zoll bei dem Schriftgrad in Punkt; `widthFactor` ist die Breite der Schrift im Verhältnis zu Calibri. */
export function textWidth(text: string, size: number, bold = false, widthFactor = 1): number {
  let units = 0
  for (const character of text) units += (WIDTHS[character] ?? FALLBACK_WIDTH)[bold ? 1 : 0]
  return (units / 1000) * (size / POINTS_PER_INCH) * widthFactor
}

/** Passt der Text in einer Zeile in die Breite (Zoll)? */
export function fitsWidth(text: string, maxWidth: number, size: number, bold = false, widthFactor = 1): boolean {
  return textWidth(text, size, bold, widthFactor) <= maxWidth * FILL
}

/** Kürzt den Text mit „…“, bis er in die Breite (Zoll) passt; ein Text, der passt, bleibt unverändert. */
export function truncateText(text: string, maxWidth: number, size: number, bold = false, widthFactor = 1): string {
  if (fitsWidth(text, maxWidth, size, bold, widthFactor)) return text
  const characters = Array.from(text)
  while (characters.length > 0) {
    characters.pop()
    const candidate = `${characters.join('').trimEnd()}${ELLIPSIS}`
    if (fitsWidth(candidate, maxWidth, size, bold, widthFactor)) return candidate
  }
  return fitsWidth(ELLIPSIS, maxWidth, size, bold, widthFactor) ? ELLIPSIS : ''
}

/** Bricht den Text an Leerzeichen um; ein Wort, das allein nicht passt, wird zeichenweise getrennt. */
export function wrapText(text: string, maxWidth: number, size: number, bold = false, widthFactor = 1): string[] {
  const lines: string[] = []
  let current = ''
  const fits = (candidate: string) => fitsWidth(candidate, maxWidth, size, bold, widthFactor)
  for (const word of text.split(BREAKING_SPACE).filter(Boolean)) {
    const candidate = current === '' ? word : `${current} ${word}`
    if (fits(candidate)) {
      current = candidate
      continue
    }
    if (current !== '') lines.push(current)
    current = word
    // Ein überlanges Wort füllt ganze Zeilen; der Rest bleibt in `current`.
    while (!fits(current) && Array.from(current).length > 1) {
      const characters = Array.from(current)
      let length = characters.length - 1
      while (length > 1 && !fits(characters.slice(0, length).join(''))) length--
      lines.push(characters.slice(0, length).join(''))
      current = characters.slice(length).join('')
    }
  }
  if (current !== '') lines.push(current)
  return lines
}

/** Bricht den Text um und kürzt die letzte erlaubte Zeile mit „…“, wenn er mehr als `maxLines` Zeilen braucht. */
export function fitLines(text: string, maxWidth: number, size: number, bold: boolean, maxLines: number, widthFactor = 1): string[] {
  const lines = wrapText(text, maxWidth, size, bold, widthFactor)
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines - 1)
  const rest = lines.slice(maxLines - 1).join(' ')
  return [...kept, truncateText(`${rest}${ELLIPSIS}`, maxWidth, size, bold, widthFactor)]
}
