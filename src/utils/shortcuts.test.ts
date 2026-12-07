// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { isTextEntryTarget, shortcutAction } from './shortcuts.ts'

const key = (name: string, modifiers: Partial<Record<'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey', boolean>> = {}) => ({
  key: name,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...modifiers,
})

describe('shortcutAction: Tastenkürzel', () => {
  it('Strg+Z macht rückgängig, Strg+Y und Strg+Umschalt+Z wiederholen, Strg+F sucht', () => {
    expect(shortcutAction(key('z', { ctrlKey: true }))).toBe('undo')
    expect(shortcutAction(key('y', { ctrlKey: true }))).toBe('redo')
    expect(shortcutAction(key('z', { ctrlKey: true, shiftKey: true }))).toBe('redo')
    expect(shortcutAction(key('f', { ctrlKey: true }))).toBe('search')
  })

  it('unterscheidet nicht nach Groß- und Kleinschreibung (Umschalt macht aus „z“ ein „Z“) und kennt die Befehlstaste des Mac', () => {
    expect(shortcutAction(key('Z', { ctrlKey: true, shiftKey: true }))).toBe('redo')
    expect(shortcutAction(key('Z', { ctrlKey: true }))).toBe('undo')
    expect(shortcutAction(key('z', { metaKey: true }))).toBe('undo')
    expect(shortcutAction(key('y', { metaKey: true }))).toBe('redo')
  })

  it('ignoriert Tasten ohne Strg, mit Alt bzw. AltGr und alle übrigen Kombinationen', () => {
    expect(shortcutAction(key('z'))).toBeNull()
    expect(shortcutAction(key('f'))).toBeNull()
    expect(shortcutAction(key('z', { ctrlKey: true, altKey: true }))).toBeNull()
    expect(shortcutAction(key('y', { ctrlKey: true, shiftKey: true }))).toBeNull()
    expect(shortcutAction(key('f', { ctrlKey: true, shiftKey: true }))).toBeNull()
    expect(shortcutAction(key('a', { ctrlKey: true }))).toBeNull()
    expect(shortcutAction(key('s', { ctrlKey: true }))).toBeNull()
  })
})

describe('isTextEntryTarget: Hier gehören die Kürzel dem Browser', () => {
  const make = (html: string): HTMLElement => {
    const host = document.createElement('div')
    host.innerHTML = html
    document.body.append(host)
    return host.firstElementChild as HTMLElement
  }

  it('erkennt Eingabefelder für Text, Zahlen, Datum und Suche, Textbereiche und Auswahllisten', () => {
    for (const html of [
      '<input type="text">',
      '<input>',
      '<input type="search">',
      '<input type="number">',
      '<input type="date">',
      '<textarea></textarea>',
      '<select><option>a</option></select>',
    ]) {
      expect(isTextEntryTarget(make(html))).toBe(true)
    }
  })

  it('erkennt Elemente mit bearbeitbarem Inhalt', () => {
    const editable = make('<div contenteditable="true">x</div>')
    // jsdom kennt isContentEditable nicht; der Browser setzt es für contenteditable.
    Object.defineProperty(editable, 'isContentEditable', { value: true })
    expect(isTextEntryTarget(editable)).toBe(true)
  })

  it('zählt Kästchen, Optionsfelder, Schaltflächen und die Seite selbst nicht dazu', () => {
    for (const html of ['<input type="checkbox">', '<input type="radio">', '<input type="button">', '<button>x</button>', '<div>x</div>']) {
      expect(isTextEntryTarget(make(html))).toBe(false)
    }
    expect(isTextEntryTarget(document.body)).toBe(false)
    expect(isTextEntryTarget(null)).toBe(false)
  })
})
