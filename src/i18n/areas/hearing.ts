import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * Frist nach § 99 Abs. 3 BetrVG (hearing.ts und die Fristfunktionen in betrvg.ts), der Hinweis zur Weiterbeschäftigung
 * (`checkContinuedEmployment`) und HearingDeadlineFields. Die deutsche Fassung muss den bisherigen Texten Zeichen für Zeichen
 * entsprechen (die Beschlussvorlage nutzt sie).
 */

/** Bezeichnung der Frist, auch als `HEARING_LABEL` in hearing.ts und in der Kopfzeile der Beschlussvorlage. */
const DEADLINE_LABEL = 'Fristablauf § 99 Abs. 3'

export const de = {
  /** Anzeige der Wochenfrist (`hearingStatus`): Kurzaussage für das Badge und Erläuterung darunter */
  status: {
    label: DEADLINE_LABEL,
    headline: (date: string) => `${DEADLINE_LABEL}: ${date}`,
    remaining: (days: number) => ` · noch ${days} ${days === 1 ? 'Tag' : 'Tage'}`,
    overdue: (days: number) => ` · abgelaufen vor ${days} ${days === 1 ? 'Tag' : 'Tagen'}`,
    lastDay: ' · heute letzter Tag',
    overdueDetail: 'Ohne fristgerechte schriftliche Verweigerung gilt die Zustimmung als erteilt (§ 99 Abs. 3 BetrVG).',
    shifted: 'Eingang plus sieben Tage fiel auf ein Wochenende und wurde auf den Montag verschoben.',
    /** Hinweis zur Berechnung, auch als `HEARING_DEADLINE_NOTE` in betrvg.ts */
    note:
      'Berechnet als Wochenfrist ab dem Eingang der Unterrichtung (§§ 187, 188 BGB); fällt das Ende auf einen Samstag oder ' +
      'Sonntag, gilt der nächste Montag (§ 193 BGB). Gesetzliche Feiertage sind nicht berücksichtigt; im Zweifel rechtlich prüfen lassen.',
    suspendedHeadline: 'Frist angehalten: Unterrichtung unvollständig',
    suspendedDetail:
      'Die Wochenfrist beginnt erst mit der vollständigen Unterrichtung. Fehlende Angaben und Unterlagen schriftlich nachfordern.',
    /** Beginnt mit einem Leerzeichen: Der Satz hängt an `suspendedDetail`. */
    suspendedPrecaution: (date: string) => ` Zur Sicherheit: Gerechnet ab dem Eingang läge das Fristende am ${date}.`,
  },

  /** Prüfhinweis zur Weiterbeschäftigung (`checkContinuedEmployment`) */
  continued: {
    /** Überschrift, auch als `CONTINUED_EMPLOYMENT_TITLE` in betrvg.ts */
    title: 'Weiterbeschäftigung prüfen (§ 102 Abs. 3 Nr. 3 BetrVG / § 1 KSchG)',
    vacancies: (count: number) => `${count} ${count === 1 ? 'unbesetzten Vakanz' : 'unbesetzten Vakanzen'}`,
    partVacancies: (count: number) => `${count} ${count === 1 ? 'Teilvakanz' : 'Teilvakanzen'} (freier Stellenanteil)`,
    join: ' und ',
    detail: (persons: number, open: string) => `${persons} Mitarbeitende ohne Planstelle im Pool gegenüber ${open} im SOLL.`,
    text: (title: string, detail: string) => `${title}: ${detail}`,
  },

  /** Felder der Sitzungsdaten zur Frist (HearingDeadlineFields) */
  fields: {
    received: 'Unterrichtung eingegangen am',
    receivedTitle:
      'Tag, an dem der Arbeitgeber den Betriebsrat unterrichtet hat: Es beginnt die Wochenfrist für die Zustimmungsverweigerung (§ 99 Abs. 3 BetrVG).',
    complete: 'Unterrichtung vollständig',
    completeHint: 'Alle erforderlichen Angaben und Unterlagen liegen vor. Ohne Haken läuft die Frist noch nicht.',
  },
}

export const en: typeof de = {
  status: {
    label: 'Deadline expiry § 99 para. 3',
    headline: (date: string) => `Deadline expiry § 99 para. 3: ${date}`,
    remaining: (days: number) => ` · ${days} ${days === 1 ? 'day' : 'days'} left`,
    overdue: (days: number) => ` · expired ${days} ${days === 1 ? 'day' : 'days'} ago`,
    lastDay: ' · last day today',
    overdueDetail: 'Without a timely written refusal, consent is deemed to have been given (§ 99 para. 3 BetrVG).',
    shifted: 'The receipt date plus seven days fell on a weekend and was moved to Monday.',
    note:
      'Calculated as a one-week period from receipt of the information (§§ 187, 188 BGB); if the end falls on a Saturday or ' +
      'Sunday, the next Monday applies (§ 193 BGB). Statutory public holidays are not taken into account; if in doubt, have it checked by a legal adviser.',
    suspendedHeadline: 'Period suspended: information incomplete',
    suspendedDetail:
      'The one-week period only begins once the information is complete. Request missing details and documents in writing.',
    suspendedPrecaution: (date: string) => ` As a precaution: counted from receipt, the period would end on ${date}.`,
  },

  continued: {
    title: 'Check continued employment (§ 102 para. 3 no. 3 BetrVG / § 1 KSchG)',
    vacancies: (count: number) => `${count} ${count === 1 ? 'unfilled vacancy' : 'unfilled vacancies'}`,
    partVacancies: (count: number) => `${count} ${count === 1 ? 'part-vacancy' : 'part-vacancies'} (free share of the position)`,
    join: ' and ',
    detail: (persons: number, open: string) =>
      `${persons} ${persons === 1 ? 'employee' : 'employees'} without a position in the pool versus ${open} in the target state.`,
    text: (title: string, detail: string) => `${title}: ${detail}`,
  },

  fields: {
    received: 'Information received on',
    receivedTitle:
      'Day on which the employer informed the works council: the one-week period for refusing consent begins (§ 99 para. 3 BetrVG).',
    complete: 'Information complete',
    completeHint: 'All required details and documents are available. Without the tick, the period is not yet running.',
  },
}

export const fr: typeof de = {
  status: {
    label: 'Expiration du délai § 99 al. 3',
    headline: (date: string) => `Expiration du délai § 99 al. 3\u00A0: ${date}`,
    remaining: (days: number) => ` · encore ${days} ${days < 2 ? 'jour' : 'jours'}`,
    overdue: (days: number) => ` · expiré il y a ${days} ${days < 2 ? 'jour' : 'jours'}`,
    lastDay: ' · dernier jour aujourd’hui',
    overdueDetail: 'Sans refus écrit dans le délai, l’accord est réputé donné (§ 99 al. 3 BetrVG).',
    shifted: 'La date de réception plus sept jours est tombée un week-end et a été reportée au lundi.',
    note:
      'Calculé comme un délai d’une semaine à compter de la réception de l’information (§§ 187, 188 BGB)\u00A0; si la fin tombe un ' +
      'samedi ou un dimanche, le lundi suivant s’applique (§ 193 BGB). Les jours fériés légaux ne sont pas pris en compte\u00A0; en cas de ' +
      'doute, faire vérifier sur le plan juridique.',
    suspendedHeadline: 'Délai suspendu\u00A0: information incomplète',
    suspendedDetail:
      'Le délai d’une semaine ne commence à courir qu’avec l’information complète. Réclamez par écrit les informations et documents manquants.',
    suspendedPrecaution: (date: string) => ` Par précaution\u00A0: calculé à partir de la réception, le délai prendrait fin le ${date}.`,
  },

  continued: {
    title: 'Vérifier le maintien dans l’emploi (§ 102 al. 3 n° 3 BetrVG / § 1 KSchG)',
    vacancies: (count: number) => `${count} ${count < 2 ? 'vacance non pourvue' : 'vacances non pourvues'}`,
    partVacancies: (count: number) => `${count} ${count < 2 ? 'vacance partielle' : 'vacances partielles'} (quote-part libre)`,
    join: ' et ',
    detail: (persons: number, open: string) =>
      `${persons} ${persons < 2 ? 'collaborateur' : 'collaborateurs'} sans poste dans le pool face à ${open} dans la situation cible.`,
    text: (title: string, detail: string) => `${title}\u00A0: ${detail}`,
  },

  fields: {
    received: 'Information reçue le',
    receivedTitle:
      'Jour où l’employeur a informé le comité d’entreprise\u00A0: le délai d’une semaine pour refuser l’accord commence à courir (§ 99 al. 3 BetrVG).',
    complete: 'Information complète',
    completeHint: 'Toutes les informations et tous les documents requis sont disponibles. Sans coche, le délai ne court pas encore.',
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = {
  // „Überschrift: Aussage“ lautet auf Englisch wie auf Deutsch; nur Französisch setzt ein geschütztes Leerzeichen vor den Doppelpunkt.
  sameAsGerman: { en: ['continued.text'], fr: [] },
  placeholders: [],
  samples: {},
}
