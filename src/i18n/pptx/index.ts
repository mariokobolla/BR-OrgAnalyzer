import type { Locale } from '../locale.ts'
import { de, type SlideTexts } from './de.ts'
import { en } from './en.ts'
import { fr } from './fr.ts'

export type { SlideTexts }

/** Folientexte aller Sprachen; nur der PowerPoint-Baustein lädt sie. */
const SLIDE_TEXTS: Readonly<Record<Locale, SlideTexts>> = { de, en, fr }

export function slideTextsFor(locale: Locale): SlideTexts {
  return SLIDE_TEXTS[locale]
}
