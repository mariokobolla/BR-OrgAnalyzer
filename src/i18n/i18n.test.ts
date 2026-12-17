import { describe, expect, it } from 'vitest'
import { LOCATION_LABELS } from '../utils/betrvg.ts'
import { formatFte, formatPercent } from '../utils/fte.ts'
import { OBS_NOTICE_TEXT, OBS_NOTICE_TITLE } from '../utils/governance.ts'
import { TOM_COLUMNS, TRANSITION_MANDATE_LABEL, formatDate } from '../utils/meetingDocument.ts'
import { OBJECTION_LABEL, POOL1_TITLE, POOL2_TITLE, TRANSFER_CONSENT_LABELS } from '../utils/pool.ts'
import { STRUCTURE_ROLE_LABELS } from '../utils/structureRole.ts'
import { TOM_ALERT_TITLE } from '../utils/tom.ts'
import { formatDateFor, formatFteFor, formatPercentFor } from './format.ts'
import { DEFAULT_LOCALE, LOCALES, LOCALE_CODES, LOCALE_NAMES, LOCALE_TAGS, isLocale, type Locale } from './locale.ts'
import { MESSAGES, type Messages } from './messages.ts'
import { slideTextsFor } from './pptx/index.ts'
import { LOCALE_STORAGE_KEY, initialLocale, loadStoredLocale, storeLocale, type LocaleStorage } from './storage.ts'
import { DICTIONARIES, areaSameAsGerman, leavesOf, renderAll, type Leaf } from './testDictionaries.ts'

const kindOf = (leaf: Leaf | undefined) => (leaf instanceof RegExp ? 'regexp' : typeof leaf)

/** Wortlaute, die in einer Sprache bewusst wie im Deutschen lauten: Eigennamen, Fachkürzel und reine Formatvorlagen. */
const SAME_AS_GERMAN: Readonly<Record<'en' | 'fr', Readonly<Record<'ui' | 'pptx', readonly string[]>>>> = {
  en: {
    ui: ['locations.FRA', 'locations.DUS', 'locations.HAM', 'locations.ESS', 'locations.MUE', 'locations.BRE', 'locations.ROT', 'locations.SBR', 'locations.PAR', 'locations.TUN'],
    pptx: ['document.untitled', 'objects.person', 'objects.pool', 'tile.fteUnit', 'summary.title', 'summary.consent', 'summary.executive', 'summary.governance', 'summary.tomHeads'],
  },
  fr: {
    ui: ['locations.DUS', 'locations.ESS', 'locations.MUE', 'locations.ROT', 'locations.PAR', 'locations.TUN'],
    pptx: ['objects.pool', 'summary.consent', 'summary.executive', 'summary.governance', 'summary.tomHeads'],
  },
}

describe('Sprachen', () => {
  it('kennt Deutsch (Standard), Englisch und Französisch in dieser Reihenfolge', () => {
    expect(LOCALES).toEqual(['de', 'en', 'fr'])
    expect(DEFAULT_LOCALE).toBe('de')
    expect(LOCALES.map((locale) => LOCALE_CODES[locale])).toEqual(['DE', 'EN', 'FR'])
    expect(LOCALES.map((locale) => LOCALE_TAGS[locale])).toEqual(['de-DE', 'en-GB', 'fr-FR'])
    expect(LOCALES.map((locale) => LOCALE_NAMES[locale])).toEqual(['Deutsch', 'English', 'Français'])
  })

  it('erkennt nur die drei Kürzel als Sprache', () => {
    for (const locale of LOCALES) expect(isLocale(locale)).toBe(true)
    for (const other of ['DE', 'it', '', undefined, null, 1]) expect(isLocale(other)).toBe(false)
  })
})

describe('Wörterbücher: Vollständigkeit', () => {
  it('verlangt die Typprüfung: Ein Wörterbuch ohne Schlüssel des Deutschen ist kein gültiges', () => {
    const { language, ...incomplete } = MESSAGES.en
    // @ts-expect-error Der Schlüssel „language“ fehlt: Englisch und Französisch müssen alle Schlüssel des Deutschen haben.
    const dictionary: Messages = incomplete
    expect(language.groupLabel).not.toBe('')
    expect('language' in dictionary).toBe(false)
  })

  describe.each(DICTIONARIES)('Wörterbuch %s', (_name, group, dictionary) => {
    const german = leavesOf(dictionary('de'))

    it.each(['en', 'fr'] as const)('hat in %s genau die Einträge des Deutschen, vom selben Typ', (locale) => {
      const other = leavesOf(dictionary(locale))
      expect([...other.keys()].sort()).toEqual([...german.keys()].sort())
      for (const [path, leaf] of german) expect(kindOf(other.get(path)), path).toBe(kindOf(leaf))
    })

    it.each(LOCALES)('hat in %s keine leeren oder unfertigen Texte', (locale) => {
      const rendered = renderAll(dictionary, locale)
      expect(rendered.size).toBeGreaterThan(50)
      for (const [path, { text }] of rendered) {
        // Zusätze wie „ · Teil 1/2“ beginnen mit einem Trennzeichen; leer ist nur ein Eintrag ohne jeden Inhalt.
        expect(text.trim(), path).not.toBe('')
        expect(text, path).not.toMatch(/undefined|NaN|\[object/)
        expect(text, path).not.toMatch(/ {2,}/)
      }
    })

    it.each(LOCALES)('nennt in %s jede Angabe, die der Aufruf übergibt (Name, Datum, Zahl)', (locale) => {
      for (const [path, { text, placeholders }] of renderAll(dictionary, locale)) {
        for (const placeholder of placeholders) expect(text, `${path}: ${placeholder}`).toContain(placeholder)
      }
    })

    it.each(['en', 'fr'] as const)('lässt in %s nichts unübersetzt außer den bekannten Eigennamen und Formaten', (locale) => {
      const reference = renderAll(dictionary, 'de')
      const identical = [...renderAll(dictionary, locale)]
        .filter(([path, { text }]) => text === reference.get(path)?.text)
        .map(([path]) => path)
      // Die Bereiche der Oberfläche (`areas/`) nennen ihre Ausnahmen selbst.
      const allowed = [...SAME_AS_GERMAN[locale][group], ...(group === 'ui' ? areaSameAsGerman(locale) : [])]
      expect(identical.filter((path) => !allowed.includes(path))).toEqual([])
    })
  })
})

describe('Wörterbücher: Französische Schreibweise', () => {
  const texts = DICTIONARIES.flatMap(([, , dictionary]) => [...renderAll(dictionary, 'fr')].map(([path, { text }]) => [path, text] as const))

  it('setzt vor Doppelpunkt, Semikolon, Frage- und Ausrufezeichen ein geschütztes Leerzeichen, nie ein gewöhnliches', () => {
    expect(texts.length).toBeGreaterThan(200)
    for (const [path, text] of texts) {
      expect(text, path).not.toMatch(/ [:;!?]/)
      expect(text, path).not.toMatch(/[^\s\u00A0\u202F\d]:(?!\d)/)
    }
  })

  it('setzt innerhalb von « » und vor dem Prozentzeichen geschützte Leerzeichen', () => {
    for (const [path, text] of texts) {
      expect(text, path).not.toMatch(/«(?!\u00A0)/)
      expect(text, path).not.toMatch(/(?<!\u00A0)»/)
      expect(text, path).not.toMatch(/ %/)
    }
  })

  it('beugt die Mehrzahl je Sprache: Französisch Null und Eins im Singular, ab Zwei im Plural', () => {
    const count = (locale: Locale) => slideTextsFor(locale).summary.count
    expect([0, 1, 2].map((n) => count('fr').position(n))).toEqual(['0 poste', '1 poste', '2 postes'])
    expect([1, 2].map((n) => count('fr').person(n))).toEqual(['1 personne', '2 personnes'])
    expect([0, 1, 2].map((n) => count('en').position(n))).toEqual(['0 positions', '1 position', '2 positions'])
    expect([1, 2].map((n) => count('de').position(n))).toEqual(['1 Stelle', '2 Stellen'])
  })
})

describe('Wörterbücher: das Deutsche gleicht den Texten der Beschlussvorlage', () => {
  it('Standorte und Strukturrollen entsprechen den bisherigen Bezeichnungen', () => {
    expect(MESSAGES.de.locations).toEqual(LOCATION_LABELS)
    expect(MESSAGES.de.structureRoles).toEqual(STRUCTURE_ROLE_LABELS)
  })

  it('Folientexte entsprechen den Konstanten von Pool, TOM, Governance und Sitzungsdaten', () => {
    const t = slideTextsFor('de')
    expect(t.pool.title1).toBe(POOL1_TITLE)
    expect(t.pool.title2).toBe(POOL2_TITLE)
    expect(t.pool.objection).toBe(OBJECTION_LABEL)
    expect(t.pool.consent).toEqual(TRANSFER_CONSENT_LABELS)
    expect(t.obs.title).toBe(OBS_NOTICE_TITLE)
    expect(t.obs.text).toBe(OBS_NOTICE_TEXT)
    expect(t.tom.alertTitle).toBe(TOM_ALERT_TITLE)
    expect(Object.values(t.tom.columns)).toEqual([...TOM_COLUMNS])
    expect(t.meta.transitionMandate).toBe(TRANSITION_MANDATE_LABEL)
  })
})

describe('Zahlen und Datum in der Schreibweise der Sprache', () => {
  it.each([0, 0.5, 1, 6, 2.25, 2.255, -0, 12.345, 1000.5, 0.1 + 0.2, -1.5])('formatFteFor(%s, „de“) schreibt wie formatFte', (value) => {
    expect(formatFteFor(value, 'de')).toBe(formatFte(value))
  })

  it.each([0, 0.2, 0.6, 1, 0.333, 0.005])('formatPercentFor(%s, „de“) schreibt wie formatPercent', (value) => {
    expect(formatPercentFor(value, 'de')).toBe(formatPercent(value))
  })

  it.each(['2026-12-07', '2026-02-30', '2026-1-7', 'abc', ''])('formatDateFor(„%s“, „de“) schreibt wie formatDate', (value) => {
    expect(formatDateFor(value, 'de')).toBe(formatDate(value))
  })

  it('trennt Dezimalstellen im Englischen mit Punkt, im Französischen mit Komma, ohne Tausendertrennzeichen', () => {
    expect([6, 2.25, 0.5, 1000.5].map((value) => formatFteFor(value, 'en'))).toEqual(['6.0', '2.25', '0.5', '1000.5'])
    expect([6, 2.25, 0.5, 1000.5].map((value) => formatFteFor(value, 'fr'))).toEqual(['6,0', '2,25', '0,5', '1000,5'])
  })

  it('schreibt Prozent im Englischen ohne, sonst mit Leerzeichen', () => {
    expect(LOCALES.map((locale) => formatPercentFor(0.6, locale))).toEqual(['60 %', '60%', '60 %'])
  })

  it('schreibt das Datum deutsch mit Punkten, englisch und französisch mit Schrägstrichen (Tag vor Monat)', () => {
    expect(LOCALES.map((locale) => formatDateFor('2026-12-07', locale))).toEqual(['07.12.2026', '07/12/2026', '07/12/2026'])
    expect(formatDateFor('2026-02-30', 'en')).toBe('30/02/2026')
    expect(formatDateFor('abc', 'fr')).toBe('abc')
  })
})

describe('Merken der Sprache', () => {
  const memory = (initial?: string) => {
    const values = new Map<string, string>(initial === undefined ? [] : [[LOCALE_STORAGE_KEY, initial]])
    const storage: LocaleStorage = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => void values.set(key, value),
    }
    return { storage, values }
  }
  const locked: LocaleStorage = {
    getItem: () => {
      throw new Error('gesperrt')
    },
    setItem: () => {
      throw new Error('gesperrt')
    },
  }

  it('startet mit der gemerkten Sprache, sonst mit Deutsch', () => {
    expect(initialLocale(memory('fr').storage)).toBe('fr')
    expect(initialLocale(memory().storage)).toBe('de')
    expect(initialLocale(null)).toBe('de')
  })

  it('ignoriert unbekannte Werte und einen gesperrten Speicher', () => {
    expect(loadStoredLocale(memory('xx').storage)).toBeNull()
    expect(loadStoredLocale(locked)).toBeNull()
    expect(initialLocale(locked)).toBe('de')
  })

  it('speichert nur das Sprachkürzel und meldet, wenn der Browser es nicht zulässt', () => {
    const { storage, values } = memory()
    expect(storeLocale('en', storage)).toBe(true)
    expect([...values]).toEqual([[LOCALE_STORAGE_KEY, 'en']])
    expect(storeLocale('en', locked)).toBe(false)
    expect(storeLocale('en', null)).toBe(false)
  })
})
