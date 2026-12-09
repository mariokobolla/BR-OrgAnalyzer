import type { Locale } from '../locale.ts'
import { NO_EXEMPTIONS, type AreaExemptions } from './types.ts'

/**
 * Texte der Kapazitäts- und Funktionsbilanz (utils/reconciliation.ts) und der TSA-Auslaufwarnung (utils/tsa.ts): die Warnungen
 * der Bilanzen und der Hinweis „TSA-Auslaufwarnung“. Die deutsche Fassung steht auch in den Beschlussvorlagen; die Wortlaute der
 * Warnungen sind vorgegeben (`tsa.warning`, `functions.gap`).
 */
export const de = {
  /** Auslaufwarnung des TSA (`tsaWarning` in utils/tsa.ts) */
  tsa: {
    /** Laufzeit hinter „nach“: „36 Monaten“, „1 Monat“ */
    afterMonths: (months: number) => `${months} ${months === 1 ? 'Monat' : 'Monaten'}`,
    /** Wort vor dem letzten Eintrag einer Aufzählung von Bereichen, mit Leerzeichen */
    listAnd: ' und ',
    /** Die Warnung als Ganzes; `clauses` sind die Aussagen je Ende der Laufzeit (`clauseFirst`, `clauseNext`) */
    warning: (clauses: string) =>
      `TSA-Auslaufwarnung: ${clauses}. Frühzeitige Qualifizierungs- und Re-Allokationsvereinbarung im Sozialplan (§ 112 BetrVG) verhandeln!`,
    /** Aussage zum frühesten Ende der Laufzeit */
    clauseFirst: (after: string, fte: string, areas: string) =>
      `Nach ${after} entfällt der TSA-Bedarf von ${fte} FTE in ${areas}`,
    /** Aussage zu jedem weiteren Ende der Laufzeit; beginnt mit dem Trennzeichen zur vorigen Aussage */
    clauseNext: (after: string, fte: string, areas: string) =>
      `; nach ${after} entfällt der TSA-Bedarf von ${fte} FTE in ${areas}`,
  },

  /** Warnungen der Kapazitätsbilanz (`calculateCapacityBalance` in utils/reconciliation.ts) */
  capacity: {
    unassigned: (fte: string) => `${fte} FTE sind noch keinem Ziel zugeordnet (Verbleib, TSA, Übergang oder Abbau).`,
    overAssigned: (fte: string) => `${fte} FTE sind mehr zugeordnet, als im IST vorhanden sind.`,
    /** Kapazität, die nach dem Ende des TSA ohne Folgegeschäft bleibt; `after` wie `tsa.afterMonths` */
    stranded: (after: string, fte: string) =>
      `Stranded Capacity: Nach ${after} (Ende des TSA) bleiben ${fte} FTE ohne Folgegeschäft in der Bank SE.`,
    /** Die Käufer-Niederlassung plant mehr Volumen, als übergeht: Aufbau mit neuen Planstellen */
    buildUp: (target: string, transfer: string, buildUp: string) =>
      `Käufer-Niederlassung: Das Zielvolumen von ${target} FTE übersteigt die übergehenden ${transfer} FTE um ${buildUp} FTE Aufbau; ` +
      'für die neuen Planstellen kann die interne Ausschreibung vor externer Besetzung verlangt werden (§ 93 BetrVG).',
    /** Die Käufer-Niederlassung plant weniger Volumen, als übergeht */
    shortfall: (target: string, transfer: string, missing: string) =>
      `Käufer-Niederlassung: Das Zielvolumen von ${target} FTE deckt die übergehenden ${transfer} FTE nicht ab; es fehlen ${missing} FTE an Zielstellen.`,
  },

  /** Warnungen der Funktionsbilanz (`calculateFunctionBalance` in utils/reconciliation.ts) bei Unterdeckung des operativen Mindestbedarfs */
  functions: {
    /** Der Wortlaut steht so in der Beschlussvorlage */
    gap: (name: string, fte: string) =>
      `⚠ Prozessrisiko / Überlastungsgefahr (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion ${name} fehlen ${fte} FTE zur operativen Mindestabdeckung.`,
    /** Die Funktion ist am Tag 1 gedeckt und fällt erst nach dem Ende des TSA unter den Mindestbedarf */
    gapAfterTsa: (name: string, fte: string) =>
      `⚠ Prozessrisiko nach TSA-Ende (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion ${name} fehlen nach Ablauf des TSA ${fte} FTE zur operativen Mindestabdeckung.`,
  },
}

export const en: typeof de = {
  tsa: {
    afterMonths: (months: number) => `${months} ${months === 1 ? 'month' : 'months'}`,
    listAnd: ' and ',
    warning: (clauses: string) =>
      `TSA expiry warning: ${clauses}. Negotiate an early qualification and reallocation agreement in the social plan (§ 112 BetrVG)!`,
    clauseFirst: (after: string, fte: string, areas: string) =>
      `After ${after}, the TSA demand of ${fte} FTE in ${areas} ceases`,
    clauseNext: (after: string, fte: string, areas: string) =>
      `; after ${after}, the TSA demand of ${fte} FTE in ${areas} ceases`,
  },

  capacity: {
    unassigned: (fte: string) => `${fte} FTE are not yet assigned to a target (remaining, TSA, transfer or reduction).`,
    overAssigned: (fte: string) => `${fte} FTE more are assigned than exist in the current state.`,
    stranded: (after: string, fte: string) =>
      `Stranded capacity: after ${after} (end of the TSA), ${fte} FTE remain at Bank SE without follow-on business.`,
    buildUp: (target: string, transfer: string, buildUp: string) =>
      `Buyer branch: the target volume of ${target} FTE exceeds the ${transfer} FTE transferring by ${buildUp} FTE of build-up; ` +
      'internal job posting of the new positions before external recruitment can be demanded (§ 93 BetrVG).',
    shortfall: (target: string, transfer: string, missing: string) =>
      `Buyer branch: the target volume of ${target} FTE does not cover the ${transfer} FTE transferring; ${missing} FTE of target positions are missing.`,
  },

  functions: {
    gap: (name: string, fte: string) =>
      `⚠ Process risk / risk of overload (§ 87 para. 1 no. 7 BetrVG): ${fte} FTE are missing in function ${name} for minimum operational coverage.`,
    gapAfterTsa: (name: string, fte: string) =>
      `⚠ Process risk after the end of the TSA (§ 87 para. 1 no. 7 BetrVG): once the TSA has ended, ${fte} FTE are missing in function ${name} for minimum operational coverage.`,
  },
}

export const fr: typeof de = {
  tsa: {
    afterMonths: (months: number) => `${months} mois`,
    listAnd: ' et ',
    warning: (clauses: string) =>
      `Avertissement d’expiration du TSA\u00A0: ${clauses}. Négocier suffisamment tôt, dans le plan social (§ 112 BetrVG), un accord de qualification et de réaffectation\u00A0!`,
    clauseFirst: (after: string, fte: string, areas: string) =>
      `après ${after}, le besoin de ${fte} ETP lié au TSA disparaît dans ${areas}`,
    clauseNext: (after: string, fte: string, areas: string) =>
      `\u00A0; après ${after}, le besoin de ${fte} ETP lié au TSA disparaît dans ${areas}`,
  },

  capacity: {
    unassigned: (fte: string) => `${fte} ETP ne sont pas encore affectés à une cible (maintien, TSA, transfert ou réduction).`,
    overAssigned: (fte: string) => `${fte} ETP de plus sont affectés qu’il n’en existe dans la situation actuelle.`,
    stranded: (after: string, fte: string) =>
      `Capacité résiduelle («\u00A0stranded capacity\u00A0»)\u00A0: après ${after} (fin du TSA), ${fte} ETP restent chez Bank SE sans activité de suite.`,
    buildUp: (target: string, transfer: string, buildUp: string) =>
      `Succursale de l’acquéreur\u00A0: le volume cible de ${target} ETP dépasse de ${buildUp} ETP de création les ${transfer} ETP transférés\u00A0; ` +
      'la publication interne des nouveaux postes avant tout recrutement externe peut être exigée (§ 93 BetrVG).',
    shortfall: (target: string, transfer: string, missing: string) =>
      `Succursale de l’acquéreur\u00A0: le volume cible de ${target} ETP ne couvre pas les ${transfer} ETP transférés\u00A0; il manque ${missing} ETP de postes cibles.`,
  },

  functions: {
    gap: (name: string, fte: string) =>
      `⚠ Risque pour les processus / risque de surcharge (§ 87 al. 1 n° 7 BetrVG)\u00A0: il manque ${fte} ETP dans la fonction ${name} pour la couverture opérationnelle minimale.`,
    gapAfterTsa: (name: string, fte: string) =>
      `⚠ Risque pour les processus après la fin du TSA (§ 87 al. 1 n° 7 BetrVG)\u00A0: à l’expiration du TSA, il manque ${fte} ETP dans la fonction ${name} pour la couverture opérationnelle minimale.`,
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = NO_EXEMPTIONS
