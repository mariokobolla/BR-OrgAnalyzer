import type { Locale } from '../locale.ts'
import { NO_EXEMPTIONS, type AreaExemptions } from './types.ts'

/**
 * Bezeichnungen der Perimeter-Triage und der Reifegrade (utils/perimeter.ts, utils/orgExplorer.ts): „Bank SE (Retained /
 * Out-of-Scope)“, „Käufer § 613a (Carve-Out)“, „Hybride Einheit (Split / Reorg & TSA)“ sowie Reifegrad 1 bis 4. Die deutsche
 * Fassung ist der Wortlaut der Beschlussvorlage und der Exporte (Wörter, keine Symbole); die Oberfläche ergänzt die
 * Farbpunkte (Grün, Rot, Gelb) selbst.
 */
export const de = {
  /** Triage einer Einheit nach der Planung des Betriebsübergangs (§ 613a BGB) */
  perimeter: {
    retained: 'Bank SE (Retained / Out-of-Scope)',
    carveout: 'Käufer § 613a (Carve-Out)',
    hybrid: 'Hybride Einheit (Split / Reorg & TSA)',
  },

  /** Einheit ohne Triage */
  untriaged: 'Nicht triagiert',

  /** Reifegrad (Stage-Gate) einer Einheit, mit der Nummer davor */
  stage: {
    1: '1. Baseline erfasst',
    2: '2. In Bearbeitung / TOM-Entwurf',
    3: '3. BR-Ausschuss geprüft',
    4: '4. Beschluss gefasst / Frozen',
  },
}

export const en: typeof de = {
  perimeter: {
    retained: 'Bank SE (retained / out of scope)',
    carveout: 'Buyer § 613a (carve-out)',
    hybrid: 'Hybrid unit (split / reorg & TSA)',
  },

  untriaged: 'Not triaged',

  stage: {
    1: '1. Baseline recorded',
    2: '2. In progress / TOM draft',
    3: '3. Reviewed by the works council committee',
    4: '4. Resolution passed / frozen',
  },
}

export const fr: typeof de = {
  perimeter: {
    retained: 'Bank SE (maintien / hors périmètre)',
    carveout: 'Acquéreur § 613a (carve-out)',
    hybrid: 'Unité hybride (scission / réorganisation & TSA)',
  },

  untriaged: 'Non triagé',

  stage: {
    1: '1. Situation de référence saisie',
    2: '2. En cours / projet de TOM',
    3: '3. Examiné par la commission du comité d’entreprise',
    4: '4. Décision prise / figé',
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = NO_EXEMPTIONS
