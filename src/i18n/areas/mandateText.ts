import type { Locale } from '../locale.ts'
import { NO_EXEMPTIONS, type AreaExemptions } from './types.ts'

/**
 * Texte des Übergangsmandats bei der Käufer-Niederlassung (utils/mandate.ts): Fristenwächter nach § 21a BetrVG samt Hinweisen
 * zur Ampel, Regel und Voraussetzungen, Besitzstands-Radar (§ 613a Abs. 1 BGB) und die Aufforderung zur internen
 * Stellenausschreibung (§ 93 BetrVG). Der vorgeschriebene deutsche Wortlaut des Alarms und der Aufforderung steht auch in den
 * Dokumenten; das Schreiben an den Arbeitgeber selbst ist immer deutsch und steht deshalb in utils/mandate.ts.
 */
export const de = {
  /** Fristenwächter des Übergangsmandats (§ 21a Abs. 1 BetrVG) */
  tracker: {
    /** Statuszeile, solange die Frist läuft; `end` ist der letzte Tag der Frist */
    running: (days: number, end: string) => `Übergangsmandat: noch ${days} ${days === 1 ? 'Tag' : 'Tage'} (bis ${end})`,
    /** Statuszeile am letzten Tag der Frist */
    endsToday: (end: string) => `Übergangsmandat: endet heute (${end})`,
    /** Statuszeile vor dem Stichtag */
    notStarted: (days: number, transferDate: string, end: string) =>
      `Übergangsmandat: Stichtag ${transferDate} in ${days} ${days === 1 ? 'Tag' : 'Tagen'} (Frist bis ${end})`,
    /** Statuszeile nach dem Fristende */
    expired: (days: number, end: string) =>
      `Übergangsmandat: abgelaufen (Fristende ${end}, vor ${days} ${days === 1 ? 'Tag' : 'Tagen'})`,
    /** Zusätze der Statuszeile, durch „ · “ angehängt */
    extended: 'verlängert um sechs Monate',
    committeeAppointed: 'Wahlvorstand bestellt',
    /** Hinweise zur Dringlichkeit; ohne Hinweis, solange die Ampel grün ist oder der Wahlvorstand bestellt ist */
    hint: {
      yellow: (end: string) =>
        'Dringend: Wahlvorstand bestellen. Der Betriebsrat muss unverzüglich Wahlvorstände bestellen (§ 21a Abs. 1 BetrVG); ' +
        `das Übergangsmandat endet spätestens am ${end}.`,
      red: (end: string) =>
        `Gefahr eines betriebsratslosen Zustands: Das Übergangsmandat endet spätestens am ${end} (§ 21a Abs. 1 BetrVG). ` +
        'Den Wahlvorstand sofort bestellen, damit die Wahl rechtzeitig stattfindet.',
      /** Ergänzung zum roten Hinweis, solange das Übergangsmandat nicht verlängert ist */
      extension:
        'Eine Verlängerung um bis zu sechs weitere Monate ist nur durch Betriebsvereinbarung oder Tarifvertrag und vor ' +
        'Fristablauf möglich.',
      expired: (end: string) =>
        `Das Übergangsmandat endete mit Ablauf des ${end} (§ 21a Abs. 1 BetrVG). Ohne bekannt gegebenes Wahlergebnis eines ` +
        'neu gewählten Betriebsrats besteht bei der Käufer-Niederlassung kein Betriebsrat mehr.',
    },
    /** Die Regel des Gesetzes in einem Absatz */
    rule:
      'Übergangsmandat (§ 21a Abs. 1 BetrVG): Der Betriebsrat bleibt für den abgespaltenen Betriebsteil im Amt und bestellt ' +
      'unverzüglich Wahlvorstände. Das Mandat endet, sobald ein neuer Betriebsrat gewählt und das Wahlergebnis bekannt gegeben ' +
      'ist, spätestens sechs Monate nach Wirksamwerden der Spaltung (Stichtag). Durch Betriebsvereinbarung oder Tarifvertrag ' +
      'lässt es sich um weitere sechs Monate verlängern, insgesamt also auf höchstens zwölf Monate.',
    /** Voraussetzungen: Der Nutzer bestätigt sie, die Berechnung prüft sie nicht */
    preconditionsIntro: 'Voraussetzungen des Übergangsmandats (bitte bestätigen; die Fristberechnung prüft sie nicht):',
    preconditions: {
      size:
        'Der abgespaltene Betriebsteil erfüllt § 1 Abs. 1 Satz 1 BetrVG: in der Regel mindestens fünf ständige ' +
        'wahlberechtigte Arbeitnehmer, von denen drei wählbar sind.',
      integration:
        'Der Betriebsteil wird nicht in einen Betrieb eingegliedert, in dem bereits ein Betriebsrat besteht (§ 21a Abs. 1 BetrVG).',
    },
  },

  /** Besitzstands-Radar (§ 613a Abs. 1 BGB) */
  entitlement: {
    /** Der Alarm bei unterschrittener Eingruppierung bzw. unterschrittenem Arbeitszeitanteil */
    alarm:
      '⚠ Besitzstandsverletzung gem. § 613a Abs. 1 BGB: Die vorgesehene Eingruppierung bei der Käufer-Niederlassung ' +
      'unterschreitet die bisherigen Arbeitsvertragsbedingungen.',
    infoTitle:
      'Hinweis zum Besitzstand (§ 613a Abs. 1 BGB): Die Stellenbezeichnung bei der Käufer-Niederlassung weicht von der ' +
      'bisherigen ab; Arbeitsvertragsbedingungen und Tätigkeit prüfen.',
    infoLocation:
      'Hinweis zum Besitzstand (§ 613a Abs. 1 BGB): Der Standort bei der Käufer-Niederlassung weicht vom bisherigen ab; ' +
      'Arbeitsvertragsbedingungen prüfen.',
    infoBoth:
      'Hinweis zum Besitzstand (§ 613a Abs. 1 BGB): Stellenbezeichnung und Standort bei der Käufer-Niederlassung weichen ' +
      'von den bisherigen ab; Arbeitsvertragsbedingungen prüfen.',
    /** Die Unterschiede im Einzelnen, durch „ · “ aneinandergereiht */
    detail: {
      grade: (from: string, to: string) => `Eingruppierung ${from} → ${to}`,
      fte: (from: string, to: string) => `Arbeitszeitanteil ${from} → ${to} FTE`,
      title: (from: string, to: string) => `Stellenbezeichnung „${from}“ → „${to}“`,
      location: (from: string, to: string) => `Standort ${from} → ${to}`,
    },
  },

  /** Ausschreibungs-Monitor (§ 93 BetrVG) */
  posting: {
    /** Die Aufforderung des Betriebsrats; Einzahl bei einer Planstelle */
    request: (count: number) =>
      `Aufforderung zur internen Stellenausschreibung gem. § 93 BetrVG für ${count} neu geschaffene ` +
      `${count === 1 ? 'Planstelle' : 'Planstellen'} bei der Käufer-Niederlassung vor externer Besetzung.`,
  },
}

export const en: typeof de = {
  tracker: {
    running: (days: number, end: string) => `Transitional mandate: ${days} ${days === 1 ? 'day' : 'days'} left (until ${end})`,
    endsToday: (end: string) => `Transitional mandate: ends today (${end})`,
    notStarted: (days: number, transferDate: string, end: string) =>
      `Transitional mandate: transfer date ${transferDate} in ${days} ${days === 1 ? 'day' : 'days'} (deadline ${end})`,
    expired: (days: number, end: string) =>
      `Transitional mandate: expired (deadline ${end}, ${days} ${days === 1 ? 'day' : 'days'} ago)`,
    extended: 'extended by six months',
    committeeAppointed: 'election committee appointed',
    hint: {
      yellow: (end: string) =>
        'Urgent: appoint the election committee. The works council must appoint election committees without delay ' +
        `(§ 21a para. 1 BetrVG); the transitional mandate ends at the latest on ${end}.`,
      red: (end: string) =>
        `Risk of having no works council: the transitional mandate ends at the latest on ${end} (§ 21a para. 1 BetrVG). ` +
        'Appoint the election committee immediately so that the election can take place in time.',
      extension:
        'An extension by up to six further months is only possible by works agreement or collective agreement, and before ' +
        'the deadline expires.',
      expired: (end: string) =>
        `The transitional mandate ended at the end of ${end} (§ 21a para. 1 BetrVG). Unless the result of the election of a new ` +
        'works council has been announced, the buyer branch no longer has a works council.',
    },
    rule:
      'Transitional mandate (§ 21a para. 1 BetrVG): the works council remains in office for the split-off part of the ' +
      'establishment and must appoint election committees without delay. The mandate ends as soon as a new works council has ' +
      'been elected and the result announced, at the latest six months after the split takes effect (transfer date). A works ' +
      'agreement or collective agreement can extend it by a further six months, i.e. to twelve months at most.',
    preconditionsIntro: 'Conditions of the transitional mandate (please confirm; the deadline calculation does not check them):',
    preconditions: {
      size:
        'The split-off part meets § 1 para. 1 sentence 1 BetrVG: as a rule at least five permanent employees entitled to ' +
        'vote, three of whom are eligible for election.',
      integration:
        'The part of the establishment is not integrated into an establishment that already has a works council (§ 21a para. 1 BetrVG).',
    },
  },

  entitlement: {
    alarm:
      '⚠ Violation of acquired rights pursuant to § 613a para. 1 BGB: The envisaged grading at the buyer branch falls ' +
      'below the previous terms of the employment contract.',
    infoTitle:
      'Note on acquired rights (§ 613a para. 1 BGB): The job title at the buyer branch differs from the previous one; ' +
      'check the terms of the employment contract and the duties.',
    infoLocation:
      'Note on acquired rights (§ 613a para. 1 BGB): The location at the buyer branch differs from the previous one; ' +
      'check the terms of the employment contract.',
    infoBoth:
      'Note on acquired rights (§ 613a para. 1 BGB): The job title and the location at the buyer branch differ from the ' +
      'previous ones; check the terms of the employment contract.',
    detail: {
      grade: (from: string, to: string) => `Grading ${from} → ${to}`,
      fte: (from: string, to: string) => `Working-time share ${from} → ${to} FTE`,
      title: (from: string, to: string) => `Job title “${from}” → “${to}”`,
      location: (from: string, to: string) => `Location ${from} → ${to}`,
    },
  },

  posting: {
    request: (count: number) =>
      `Request for internal job posting pursuant to § 93 BetrVG for ${count} newly created ` +
      `${count === 1 ? 'position' : 'positions'} at the buyer branch before external recruitment.`,
  },
}

export const fr: typeof de = {
  tracker: {
    running: (days: number, end: string) => `Mandat transitoire\u00A0: encore ${days} ${days < 2 ? 'jour' : 'jours'} (jusqu’au ${end})`,
    endsToday: (end: string) => `Mandat transitoire\u00A0: prend fin aujourd’hui (${end})`,
    notStarted: (days: number, transferDate: string, end: string) =>
      `Mandat transitoire\u00A0: date du transfert ${transferDate} dans ${days} ${days < 2 ? 'jour' : 'jours'} (échéance le ${end})`,
    expired: (days: number, end: string) =>
      `Mandat transitoire\u00A0: expiré (échéance le ${end}, il y a ${days} ${days < 2 ? 'jour' : 'jours'})`,
    extended: 'prolongé de six mois',
    committeeAppointed: 'commission électorale désignée',
    hint: {
      yellow: (end: string) =>
        'Urgent\u00A0: désigner la commission électorale. Le comité d’entreprise doit désigner sans délai des commissions ' +
        `électorales (§ 21a al. 1 BetrVG)\u00A0; le mandat transitoire prend fin au plus tard le ${end}.`,
      red: (end: string) =>
        `Risque d’absence de comité d’entreprise\u00A0: le mandat transitoire prend fin au plus tard le ${end} ` +
        '(§ 21a al. 1 BetrVG). Désignez immédiatement la commission électorale afin que l’élection ait lieu à temps.',
      extension:
        'Une prolongation de six mois supplémentaires au plus n’est possible que par accord d’entreprise ou convention ' +
        'collective, et avant l’expiration du délai.',
      expired: (end: string) =>
        `Le mandat transitoire a pris fin à l’expiration du ${end} (§ 21a al. 1 BetrVG). Faute de proclamation du résultat de ` +
        'l’élection d’un nouveau comité d’entreprise, la succursale de l’acquéreur n’a plus de comité d’entreprise.',
    },
    rule:
      'Mandat transitoire (§ 21a al. 1 BetrVG)\u00A0: le comité d’entreprise reste en fonction pour la partie scindée de ' +
      'l’établissement et doit désigner sans délai des commissions électorales. Le mandat prend fin dès qu’un nouveau comité ' +
      'd’entreprise est élu et que le résultat est proclamé, au plus tard six mois après la prise d’effet de la scission ' +
      '(date du transfert). Un accord d’entreprise ou une convention collective peut le prolonger de six mois supplémentaires, ' +
      'soit douze mois au maximum.',
    preconditionsIntro: 'Conditions du mandat transitoire (à confirmer\u00A0; le calcul du délai ne les vérifie pas)\u00A0:',
    preconditions: {
      size:
        'La partie scindée remplit les conditions du § 1 al. 1 phrase 1 BetrVG\u00A0: en règle générale au moins cinq ' +
        'salariés permanents électeurs, dont trois sont éligibles.',
      integration:
        'La partie d’établissement n’est pas intégrée dans un établissement qui dispose déjà d’un comité d’entreprise (§ 21a al. 1 BetrVG).',
    },
  },

  entitlement: {
    alarm:
      '⚠ Atteinte aux droits acquis conformément au § 613a al. 1 BGB\u00A0: le classement prévu auprès de la succursale de ' +
      'l’acquéreur est inférieur aux conditions actuelles du contrat de travail.',
    infoTitle:
      'Remarque sur les droits acquis (§ 613a al. 1 BGB)\u00A0: l’intitulé du poste auprès de la succursale de l’acquéreur ' +
      'diffère de l’intitulé actuel\u00A0; vérifier les conditions du contrat de travail et les fonctions exercées.',
    infoLocation:
      'Remarque sur les droits acquis (§ 613a al. 1 BGB)\u00A0: le site auprès de la succursale de l’acquéreur diffère du ' +
      'site actuel\u00A0; vérifier les conditions du contrat de travail.',
    infoBoth:
      'Remarque sur les droits acquis (§ 613a al. 1 BGB)\u00A0: l’intitulé du poste et le site auprès de la succursale de ' +
      'l’acquéreur diffèrent des données actuelles\u00A0; vérifier les conditions du contrat de travail.',
    detail: {
      grade: (from: string, to: string) => `Classement ${from} → ${to}`,
      fte: (from: string, to: string) => `Quotité de travail ${from} → ${to} ETP`,
      title: (from: string, to: string) => `Intitulé du poste «\u00A0${from}\u00A0» → «\u00A0${to}\u00A0»`,
      location: (from: string, to: string) => `Site ${from} → ${to}`,
    },
  },

  posting: {
    request: (count: number) =>
      `Demande de publication interne de postes conformément au § 93 BetrVG pour ${count} ` +
      `${count < 2 ? 'poste nouvellement créé' : 'postes nouvellement créés'} auprès de la succursale de l’acquéreur ` +
      'avant tout recrutement externe.',
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = NO_EXEMPTIONS
