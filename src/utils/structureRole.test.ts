import { describe, expect, it } from 'vitest'
import type { StructureRole } from '../types.ts'
import { detectStructureRole, parseStructureRole, structureRoleOf } from './structureRole.ts'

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
})
