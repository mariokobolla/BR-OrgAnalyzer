import type { Locale } from '../locale.ts'
import { NO_EXEMPTIONS, type AreaExemptions } from './types.ts'

/**
 * Gemeinsame Wörter der Oberfläche, die in mehreren Komponenten vorkommen. Bereiche dürfen sie lesen
 * (`useI18n().t.common`), aber nicht ändern; wer ein weiteres gemeinsames Wort braucht, legt es in seinem eigenen Bereich an.
 */
export const de = {
  cancel: 'Abbrechen',
  close: 'Schließen',
  apply: 'Übernehmen',
  undo: 'Rückgängig',
  redo: 'Wiederholen',
  edit: 'Bearbeiten',
  remove: 'Entfernen',
}

export const en: typeof de = {
  cancel: 'Cancel',
  close: 'Close',
  apply: 'Apply',
  undo: 'Undo',
  redo: 'Redo',
  edit: 'Edit',
  remove: 'Remove',
}

export const fr: typeof de = {
  cancel: 'Annuler',
  close: 'Fermer',
  apply: 'Appliquer',
  // „Défaire“ statt „Annuler“, damit Rückgängig und Abbrechen im selben Fenster nicht gleich heißen
  undo: 'Défaire',
  redo: 'Rétablir',
  edit: 'Modifier',
  remove: 'Retirer',
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = NO_EXEMPTIONS
