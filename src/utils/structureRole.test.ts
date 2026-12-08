import { describe, expect, it } from 'vitest'
import { MESSAGES } from '../i18n/messages.ts'
import { LOCALES } from '../i18n/locale.ts'
import type { StructureRole } from '../types.ts'
import { STRUCTURE_ROLES, detectStructureRole, parseStructureRole, structureRoleOf } from './structureRole.ts'

describe('detectStructureRole', () => {
  const cases: [string, StructureRole | undefined][] = [
    ['Bereichsleitung PWM', 'bereichsleitung'],
    ['Bereichsleiterin', 'bereichsleitung'],
    ['stellv. Bereichsleiter/in', 'bereichsleitung'],
    ['Leiter Bereich Risiko', 'bereichsleitung'],
    ['Leitung Zentralbereich Personal', 'bereichsleitung'],
    ['Abteilungsleitung Kredit', 'abteilungsleitung'],
    ['Abteilungsleiter*in', 'abteilungsleitung'],
    ['Leiter der Abteilung Zahlungsverkehr', 'abteilungsleitung'],
    ['Gruppenleiter Reporting', 'gruppenleitung'],
    ['Leitung Gruppe Meldewesen', 'gruppenleitung'],
    ['Teamleitung', 'teamleitung'],
    ['Teamleiterin Ordering', 'teamleitung'],
    ['Sachgebietsleiter Revision', 'teamleitung'],
    ['Team Lead Payments', 'teamleitung'],
    ['Leiter Team Reporting', 'teamleitung'],
    ['Fachexperte Compliance', 'fachstruktur'],
    ['Senior Spezialist Kredit', 'fachstruktur'],
    ['Expert Risk', 'fachstruktur'],
    ['Vorstand COO', 'vorstand'],
    ['Mitglied des Vorstands', 'vorstand'],
    // Leitungsfunktionen haben Vorrang vor Fachstruktur und Vorstand.
    ['Abteilungsleitung Experten', 'abteilungsleitung'],
    ['Teamleitung Experten', 'teamleitung'],
    ['Bereichsleiter Vorstandsstab', 'bereichsleitung'],
    // Nicht erkannt: Die Prüfung nutzt dann ihre Näherung.
    ['Head of Ordering', undefined],
    ['Referent', undefined],
    ['Sachbearbeiterin Ordering', undefined],
    ['Leiter Expertenteam', undefined],
    ['Head of Experts', undefined],
    ['Leiter Gruppenkoordination', undefined],
    ['Leiter Bereichsübergreifende Projekte', undefined],
    ['Team Leadership Programm', undefined],
    ['', undefined],
  ]

  it.each(cases)('ordnet „%s“ der Rolle %s zu', (title, role) => {
    expect(detectStructureRole(title)).toBe(role)
  })
})

describe('structureRoleOf', () => {
  it('bevorzugt die ausdrücklich gesetzte Rolle vor dem Titel', () => {
    expect(structureRoleOf({ title: 'Abteilungsleitung', structureRole: 'fachstruktur' })).toBe('fachstruktur')
    expect(structureRoleOf({ title: 'Referent', structureRole: 'teamleitung' })).toBe('teamleitung')
    expect(structureRoleOf({ title: 'Abteilungsleitung' })).toBe('abteilungsleitung')
    expect(structureRoleOf({ title: 'Referent' })).toBeUndefined()
  })
})

describe('parseStructureRole', () => {
  it('liest Kennung und Klartext, auch mit anderer Schreibweise', () => {
    expect(parseStructureRole('gruppenleitung')).toBe('gruppenleitung')
    expect(parseStructureRole(' FACHSTRUKTUR ')).toBe('fachstruktur')
    expect(parseStructureRole('Vorstand')).toBe('vorstand')
    expect(parseStructureRole('Teamleiter')).toBe('teamleitung')
    expect(parseStructureRole('Team-/Sachgebietsleitung')).toBe('teamleitung')
    expect(parseStructureRole('Abteilungsleiterin')).toBe('abteilungsleitung')
  })

  it('unterscheidet „automatisch“ (null) von einer unbekannten Angabe (undefined)', () => {
    for (const automatic of ['', '  ', '-', 'auto', 'Automatisch aus Titel ableiten']) {
      expect(parseStructureRole(automatic), automatic).toBeNull()
    }
    expect(parseStructureRole('Chef')).toBeUndefined()
    expect(parseStructureRole('Head of Ordering')).toBeUndefined()
  })

  it('erkennt „automatisch“ auch englisch und französisch', () => {
    for (const automatic of ['automatic', 'Automatique', 'none', 'sans', 'Derive automatically from title']) {
      expect(parseStructureRole(automatic), automatic).toBeNull()
    }
  })

  it.each(LOCALES)('liest die Bezeichnungen der Oberfläche in %s (Spalte „Strukturrolle“)', (locale) => {
    for (const role of STRUCTURE_ROLES) {
      expect(parseStructureRole(MESSAGES[locale].structureRoles[role]), MESSAGES[locale].structureRoles[role]).toBe(role)
    }
  })

  it('liest englische und französische Rollennamen mit anderer Schreibweise', () => {
    expect(parseStructureRole('division head')).toBe('bereichsleitung')
    expect(parseStructureRole('  Direction de département ')).toBe('abteilungsleitung')
    expect(parseStructureRole('Direction de groupe')).toBe('gruppenleitung')
    expect(parseStructureRole('Responsable d’équipe')).toBe('teamleitung')
    expect(parseStructureRole('Specialist track')).toBe('fachstruktur')
    expect(parseStructureRole('Management Board')).toBe('vorstand')
  })
})

describe('detectStructureRole: englische und französische Bezeichnungen', () => {
  const cases: [string, StructureRole | undefined][] = [
    ['Division Head', 'bereichsleitung'],
    ['Head of Division', 'bereichsleitung'],
    ['Head of the Division Retail', 'bereichsleitung'],
    ['Directeur de division', 'bereichsleitung'],
    ['Directrice de division', 'bereichsleitung'],
    ['Responsable de division', 'bereichsleitung'],
    ['Direction de division', 'bereichsleitung'],
    ['Department Head', 'abteilungsleitung'],
    ['Head of Department', 'abteilungsleitung'],
    ['Head of Department Payments', 'abteilungsleitung'],
    ['Chef de département', 'abteilungsleitung'],
    ['Cheffe de département', 'abteilungsleitung'],
    ['Responsable de département', 'abteilungsleitung'],
    // Ohne Akzente und mit gerader oder typografischer Apostrophe
    ['Chef de departement', 'abteilungsleitung'],
    ['Group Head', 'gruppenleitung'],
    ['Head of Group', 'gruppenleitung'],
    ['Chef de groupe', 'gruppenleitung'],
    ['Cheffe de groupe', 'gruppenleitung'],
    ['Team Lead', 'teamleitung'],
    ['Team Leader', 'teamleitung'],
    ['Head of Team', 'teamleitung'],
    ['Team Head', 'teamleitung'],
    ['Team / Section Lead', 'teamleitung'],
    ['Chef d’équipe', 'teamleitung'],
    ["Chef d'equipe", 'teamleitung'],
    ['Cheffe d’équipe', 'teamleitung'],
    ['Responsable d’équipe', 'teamleitung'],
    ['Responsable de l’équipe Paiements', 'teamleitung'],
    ['Responsable d’équipe / de domaine', 'teamleitung'],
    ['Specialist', 'fachstruktur'],
    ['Expert', 'fachstruktur'],
    ['Analyst', 'fachstruktur'],
    ['Senior Analyst Kredit', 'fachstruktur'],
    ['Analystin', 'fachstruktur'],
    ['Analyste crédit', 'fachstruktur'],
    ['Spécialiste', 'fachstruktur'],
    ['Specialiste crédit', 'fachstruktur'],
    ['Chargé de mission', 'fachstruktur'],
    ['Chargée de clientèle', 'fachstruktur'],
    ['Chargé d’affaires', 'fachstruktur'],
    ['Filière d’expertise', 'fachstruktur'],
    ['Management Board', 'vorstand'],
    ['Member of the Management Board', 'vorstand'],
    ['Executive Board', 'vorstand'],
    ['Board Member', 'vorstand'],
    ['Directoire', 'vorstand'],
    ['Membre du directoire', 'vorstand'],
    // Leitungsfunktionen haben auch hier Vorrang vor Fachstruktur und Vorstand.
    ['Department Head Experts', 'abteilungsleitung'],
    ['Chef de groupe Analystes', 'gruppenleitung'],
    ['Division Head Executive Board Office', 'bereichsleitung'],
    // Ein Leitungsbegriff ohne passende Einheit macht aus einer Fachstelle keine: Die Prüfung nutzt dann ihre Näherung.
    ['Head of Analysts', undefined],
    ['Lead Analyst', undefined],
    ['Responsable des experts', undefined],
    ['Directeur des spécialistes', undefined],
    ['Group Head of Compliance', undefined],
    ['Head of Ordering', undefined],
    ['Team Leadership Programme', undefined],
    ['Chef de projet', undefined],
    ['Directeur', undefined],
    ['Responsable qualité', undefined],
    // Nur ganze Wörter: kein Treffer mitten in einem Wort
    ['Subdivision Head', undefined],
    ['Analytiker', undefined],
    ['Kreditanalyst', undefined],
    ['Chargement de données', undefined],
  ]

  it.each(cases)('ordnet „%s“ der Rolle %s zu', (title, role) => {
    expect(detectStructureRole(title)).toBe(role)
  })

  it('lässt deutsche Bezeichnungen unverändert: Wo beide Sprachen passen, entscheidet die deutsche', () => {
    expect(detectStructureRole('Teamleiter Department Head')).toBe('teamleitung')
    expect(detectStructureRole('Bereichsleiter Management Board Office')).toBe('bereichsleitung')
    expect(detectStructureRole('Fachexperte Compliance')).toBe('fachstruktur')
    expect(detectStructureRole('Spezialistin Kredit')).toBe('fachstruktur')
    expect(detectStructureRole('Referent')).toBeUndefined()
    expect(detectStructureRole('Referentin Strategie')).toBeUndefined()
    expect(detectStructureRole('Berater')).toBeUndefined()
    expect(detectStructureRole('Leiter Expertenteam')).toBeUndefined()
  })

  it('gilt auch für die Stelle selbst, die ausdrücklich gesetzte Rolle geht vor', () => {
    expect(structureRoleOf({ title: 'Division Head' })).toBe('bereichsleitung')
    expect(structureRoleOf({ title: 'Analyst' })).toBe('fachstruktur')
    expect(structureRoleOf({ title: 'Analyst', structureRole: 'teamleitung' })).toBe('teamleitung')
  })
})
