import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * Texte der Szenarien (utils/scenarios.ts): Vorschlagsnamen („Management-Plan“, „BR-Gegenentwurf“), Bezeichnung der Urheber,
 * Bezeichnungen der Kennzahlen des Szenario-Vergleichs und die Sätze seiner Zusammenfassung. Die deutsche Fassung steht auch in
 * der Beschlussvorlage (Abschnitt Szenario-Vergleich). Die Namen der Szenarien sind Daten des Nutzers: Die Vorschlagsnamen
 * folgen der Sprache beim Anlegen und sind danach nicht mehr an sie gebunden.
 */
export const de = {
  /** Urheber eines Szenarios: die Arbeitgeberseite oder der Betriebsrat */
  author: {
    management: 'Management',
    works_council: 'Betriebsrat',
  },

  /** Vorgeschlagener Name eines neuen Szenarios je Urheber */
  defaultName: {
    management: 'Management-Plan',
    works_council: 'BR-Gegenentwurf',
  },

  /** Kennzahlen des Vergleichs (Zeilen der Tabelle und Aussagen der Zusammenfassung); die Einheit steht, wo sie nicht FTE ist, in der Bezeichnung */
  kpi: {
    istFte: 'IST-Volumen',
    keepFte: 'Verbleib Bank SE',
    tsaFte: 'TSA-Kapazität',
    transferFte: 'Übergang § 613a BGB',
    cutFte: 'Abbau',
    newFte: 'Aufbau',
    day1Fte: 'Stellenvolumen Bank SE am Tag 1',
    afterTsaFte: 'Stellenvolumen Bank SE nach TSA-Ende',
    strandedFte: 'Stranded Capacity nach TSA-Ende (Kapazität ohne Folgegeschäft)',
    tsaFteMonths: 'TSA-Umfang (FTE-Monate, Kostenindikator)',
    gapCount: 'Funktionen unter dem Mindestbedarf',
    gapFte: 'Fehlende FTE gegenüber dem Mindestbedarf',
    unbalancedCount: 'Nicht ausgeglichene Funktionsblöcke',
    transferRatio: 'Übergangsquote',
    targetTransferRatio: 'Ziel-Übergangsquote',
    transferRatioDeviation: 'Abweichung von der Ziel-Übergangsquote',
    tsaMonths: 'Standard-Laufzeit des TSA (Monate)',
    istHeads: 'Köpfe im IST',
    cutHeads: 'Köpfe im Abbau (Schätzung)',
    transferHeads: 'Köpfe im Übergang (Schätzung)',
  },

  /** Zusammenfassung des Vergleichs von Szenario B mit Szenario A (`a`, `b` sind die Namen der Szenarien) */
  summary: {
    identical: (a: string, b: string) =>
      `Die Szenarien „${a}“ und „${b}“ stimmen überein: Funktionsblöcke, Planungsparameter und Kennzahlen sind gleich.`,
    /** Zahl der Funktionsblöcke, in denen B von A abweicht (auch Blöcke, die es nur in einem Szenario gibt) */
    blocks: (b: string, a: string, changed: number, total: number) =>
      `„${b}“ weicht von „${a}“ in ${changed} von ${total} ${total === 1 ? 'Funktionsblock' : 'Funktionsblöcken'} ab.`,
    /** Funktionsblöcke, die es nur in einem Szenario gibt; `blocks` ist die Aufzählung ihrer Namen */
    onlyIn: (scenario: string, blocks: string) => `Nur in „${scenario}“ vorhanden: ${blocks}.`,
    /** Name eines Funktionsblocks in einer Aufzählung */
    quoted: (name: string) => `„${name}“`,
    /** Eine Kennzahl in B und A mit der Differenz B − A; die Werte tragen ihre Einheit, die Differenz ihr Vorzeichen */
    measure: (label: string, b: string, valueB: string, a: string, valueA: string, delta: string) =>
      `${label}: ${valueB} in „${b}“ gegenüber ${valueA} in „${a}“ (${delta}).`,
    /** Menge in FTE */
    fte: (value: string) => `${value} FTE`,
    /** Übergangsquote mit der Zielquote, wenn eine gesetzt ist */
    ratioWithTarget: (ratio: string, target: string) => `${ratio} (Ziel ${target})`,
    /** Differenz einer Quote in Prozentpunkten */
    points: (value: number) => `${value} ${value === 1 ? 'Prozentpunkt' : 'Prozentpunkte'}`,
    departments: (names: string) => `Betroffene Abteilungen: ${names}.`,
    /** Funktionsblöcke ohne Abteilung in der Aufzählung der Abteilungen */
    noDepartment: 'ohne Abteilung',
  },
}

export const en: typeof de = {
  author: {
    management: 'Management',
    works_council: 'Works council',
  },

  defaultName: {
    management: 'Management plan',
    works_council: 'Works council counter-proposal',
  },

  kpi: {
    istFte: 'Current volume',
    keepFte: 'Remaining at Bank SE',
    tsaFte: 'TSA capacity',
    transferFte: 'Transfer § 613a BGB',
    cutFte: 'Reduction',
    newFte: 'Build-up',
    day1Fte: 'Bank SE position volume on Day 1',
    afterTsaFte: 'Bank SE position volume after the end of the TSA',
    strandedFte: 'Stranded capacity after the end of the TSA (capacity without follow-on business)',
    tsaFteMonths: 'TSA volume (FTE months, cost indicator)',
    gapCount: 'Functions below minimum demand',
    gapFte: 'FTE missing against minimum demand',
    unbalancedCount: 'Unbalanced functional blocks',
    transferRatio: 'Transfer ratio',
    targetTransferRatio: 'Target transfer ratio',
    transferRatioDeviation: 'Deviation from the target transfer ratio',
    tsaMonths: 'Default TSA term (months)',
    istHeads: 'Heads in the current state',
    cutHeads: 'Heads in reduction (estimate)',
    transferHeads: 'Heads in transfer (estimate)',
  },

  summary: {
    identical: (a: string, b: string) =>
      `The scenarios “${a}” and “${b}” are identical: functional blocks, planning parameters and key figures are the same.`,
    blocks: (b: string, a: string, changed: number, total: number) =>
      `“${b}” differs from “${a}” in ${changed} of ${total} functional ${total === 1 ? 'block' : 'blocks'}.`,
    onlyIn: (scenario: string, blocks: string) => `Only in “${scenario}”: ${blocks}.`,
    quoted: (name: string) => `“${name}”`,
    measure: (label: string, b: string, valueB: string, a: string, valueA: string, delta: string) =>
      `${label}: ${valueB} in “${b}” compared with ${valueA} in “${a}” (${delta}).`,
    fte: (value: string) => `${value} FTE`,
    ratioWithTarget: (ratio: string, target: string) => `${ratio} (target ${target})`,
    points: (value: number) => `${value} percentage ${value === 1 ? 'point' : 'points'}`,
    departments: (names: string) => `Affected departments: ${names}.`,
    noDepartment: 'no department',
  },
}

export const fr: typeof de = {
  author: {
    management: 'Direction',
    works_council: 'Comité d’entreprise',
  },

  defaultName: {
    management: 'Plan de la direction',
    works_council: 'Contre-proposition du comité d’entreprise',
  },

  kpi: {
    istFte: 'Volume actuel',
    keepFte: 'Maintien chez Bank SE',
    tsaFte: 'Capacité TSA',
    transferFte: 'Transfert § 613a BGB',
    cutFte: 'Réduction',
    newFte: 'Création',
    day1Fte: 'Volume de postes de Bank SE au Jour 1',
    afterTsaFte: 'Volume de postes de Bank SE après la fin du TSA',
    strandedFte: 'Capacité résiduelle («\u00A0stranded capacity\u00A0») après la fin du TSA (capacité sans activité de suite)',
    tsaFteMonths: 'Volume du TSA (ETP-mois, indicateur de coût)',
    gapCount: 'Fonctions sous le besoin minimal',
    gapFte: 'ETP manquants par rapport au besoin minimal',
    unbalancedCount: 'Blocs fonctionnels non équilibrés',
    transferRatio: 'Taux de transfert',
    targetTransferRatio: 'Taux de transfert cible',
    transferRatioDeviation: 'Écart par rapport au taux de transfert cible',
    tsaMonths: 'Durée standard du TSA (mois)',
    istHeads: 'Têtes dans la situation actuelle',
    cutHeads: 'Têtes en réduction (estimation)',
    transferHeads: 'Têtes en transfert (estimation)',
  },

  summary: {
    identical: (a: string, b: string) =>
      `Les scénarios «\u00A0${a}\u00A0» et «\u00A0${b}\u00A0» sont identiques\u00A0: les blocs fonctionnels, les paramètres de planification et les indicateurs sont les mêmes.`,
    blocks: (b: string, a: string, changed: number, total: number) =>
      `«\u00A0${b}\u00A0» diffère de «\u00A0${a}\u00A0» pour ${changed} ${changed < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'} sur ${total}.`,
    onlyIn: (scenario: string, blocks: string) => `Uniquement dans «\u00A0${scenario}\u00A0»\u00A0: ${blocks}.`,
    quoted: (name: string) => `«\u00A0${name}\u00A0»`,
    measure: (label: string, b: string, valueB: string, a: string, valueA: string, delta: string) =>
      `${label}\u00A0: ${valueB} dans «\u00A0${b}\u00A0» contre ${valueA} dans «\u00A0${a}\u00A0» (${delta}).`,
    fte: (value: string) => `${value} ETP`,
    ratioWithTarget: (ratio: string, target: string) => `${ratio} (cible ${target})`,
    points: (value: number) => `${value} ${value < 2 ? 'point' : 'points'} de pourcentage`,
    departments: (names: string) => `Départements concernés\u00A0: ${names}.`,
    noDepartment: 'sans département',
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = {
  // „Management“ und „… FTE“ lauten im Englischen wie im Deutschen (FTE ist ein Kürzel; im Französischen steht „ETP“)
  sameAsGerman: { en: ['author.management', 'summary.fte'], fr: [] },
  placeholders: [],
  samples: {},
}
