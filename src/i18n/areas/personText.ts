import type { Locale } from '../locale.ts'
import { NO_EXEMPTIONS, type AreaExemptions } from './types.ts'

/**
 * Texte der Personenbilanz und der bilateralen Zuordnungsmatrix (utils/personBalance.ts): Bezeichnung der Zustände einer Person
 * (Verbleib, Übergang, Pool 1, Pool 2, Ausscheiden und die Fehlerzustände Doppelzuordnung und verloren), Rechtsgrundlage und
 * BR-Verfahren je Zustand, Gründe des Ausscheidens und die Hinweise zu verlorenen, doppelt zugeordneten und beim Käufer noch
 * nicht erfassten Köpfen sowie zu Widersprüchen, deren Person die Käufer-Niederlassung noch führt. Die deutsche Fassung steht
 * auch in den Dokumenten (Beschlussvorlage). Rechtsnormen bleiben in allen Sprachen deutsch.
 */
export const de = {
  /** Bezeichnung der Zustände einer Person: Zeile der Zuordnungsmatrix und Zahlen der Personenbilanz */
  labels: {
    retained: 'Verbleib Bank SE',
    transferred: 'Übergang Käufer-Niederlassung',
    pool1: 'Pool 1 (Bank SE): Verbleib ungeklärt',
    pool2: 'Pool 2: Übergang ohne Day-1-Stelle',
    departed: 'Reales Ausscheiden',
    conflict: 'Doppelt zugeordnet',
    lost: 'Nicht zugeordnet (verloren)',
  },

  /** Rechtsgrundlage und BR-Verfahren je Zustand (letzte Spalte der Zuordnungsmatrix) */
  basis: {
    retained: 'Verbleib Bank SE (§ 99 BetrVG bei Versetzung oder Umgruppierung)',
    transferred: 'Übergang (§ 613a BGB) → § 99 BetrVG Eingruppierung bei der Käufer-Niederlassung, Besitzstand wahren',
    pool1: 'Pool 1: Weiterbeschäftigung und Sozialplan prüfen (§§ 102, 111, 112 BetrVG)',
    pool1Objected: 'Widerspruch (§ 613a Abs. 6 BGB): bleibt bei der Bank SE, Kündigungsschutz, Pool 1',
    pool2: 'Übergang vorgesehen, noch ohne Day-1-Stelle bei der Käufer-Niederlassung: Stelle zuordnen',
    /** Pool 2 mit Besetzungsvorschlag auf einer Stelle der Käufer-Niederlassung (der Vorschlag besetzt die Stelle noch nicht) */
    pool2Proposal:
      'Übergang vorgesehen, Besetzungsvorschlag liegt vor, noch ohne Day-1-Stelle bei der Käufer-Niederlassung: Vorschlag übernehmen',
    /** `reason`: Grund des Ausscheidens, siehe `reasons` */
    departed: (reason: string) => `${reason}: geordnetes Ausscheiden`,
    departedUnknown: 'Geordnetes Ausscheiden',
    conflict: 'Doppelzuordnung: klären, wo die Person arbeitet',
    lost: 'Keine Zuordnung: Pool oder Ausscheiden erfassen',
  },

  /** Gründe des Ausscheidens (geordneter Austritt, kein Personalabbau durch Kündigung) */
  reasons: {
    retirement: 'Rente',
    partial_retirement: 'Altersteilzeit',
    termination_agreement: 'Aufhebungsvertrag',
    resignation: 'Eigenkündigung',
    other: 'Sonstiges',
  },

  /** Hinweise der Personenbilanz; `names` nennt höchstens fünf Namen, danach „…“ */
  warnings: {
    /** Erhaltungssatz verletzt: Köpfe des IST ohne jeden Zustand */
    lost: (count: number, names: string) =>
      count === 1
        ? `⚠ Erhaltungssatz verletzt: 1 Kopf des IST ist weder einer SOLL-Stelle noch einem Pool noch einem Ausscheiden zugeordnet (verlorener Kopf: ${names}). Pool oder Ausscheiden erfassen.`
        : `⚠ Erhaltungssatz verletzt: ${count} Köpfe des IST sind weder einer SOLL-Stelle noch einem Pool noch einem Ausscheiden zugeordnet (verlorene Köpfe: ${names}). Pool oder Ausscheiden erfassen.`,
    /** Personen, die im SOLL sowohl der Bank SE als auch der Käufer-Niederlassung zugeordnet sind */
    conflict: (count: number, names: string) =>
      count === 1
        ? `⚠ Doppelzuordnung: 1 Person ist im SOLL sowohl der Bank SE als auch der Käufer-Niederlassung zugeordnet (${names}). Klären, wo die Person arbeitet.`
        : `⚠ Doppelzuordnung: ${count} Personen sind im SOLL sowohl der Bank SE als auch der Käufer-Niederlassung zugeordnet (${names}). Klären, wo die Personen arbeiten.`,
    /** Widerspruch (§ 613a Abs. 6 BGB) erfasst und als Pool 1 gezählt, die Käufer-Niederlassung führt die Person aber noch: Hinweis zur Bereinigung */
    objectedAtBuyer: (count: number, names: string) =>
      count === 1
        ? `Hinweis: 1 Person hat dem Übergang widersprochen (§ 613a Abs. 6 BGB), steht aber noch bei der Käufer-Niederlassung, auf einer Stelle, als Besetzungsvorschlag oder als Pool-Eintrag (${names}). Die Person bleibt bei der Bank SE (Pool 1): Käufer-Niederlassung bereinigen.`
        : `Hinweis: ${count} Personen haben dem Übergang widersprochen (§ 613a Abs. 6 BGB), stehen aber noch bei der Käufer-Niederlassung, auf einer Stelle, als Besetzungsvorschlag oder als Pool-Eintrag (${names}). Die Personen bleiben bei der Bank SE (Pool 1): Käufer-Niederlassung bereinigen.`,
    /** Widerspruch nur im Pool der Käufer-Niederlassung erfasst (ältere Stände): Er wirkt bei der Bank SE und ist dort zu erfassen */
    objectedOnlyAtBuyer: (count: number, names: string) =>
      count === 1
        ? `Hinweis: Bei 1 Person ist der Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB) nur bei der Käufer-Niederlassung erfasst (${names}). Er wirkt bei der Bank SE: im Pool der Käufer-Niederlassung „Bei der Bank SE erfassen“ wählen.`
        : `Hinweis: Bei ${count} Personen ist der Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB) nur bei der Käufer-Niederlassung erfasst (${names}). Er wirkt bei der Bank SE: im Pool der Käufer-Niederlassung „Bei der Bank SE erfassen“ wählen.`,
    /** Personen aus Pool 2 der Bank SE, die bei der Käufer-Niederlassung noch nirgends vorkommen (Hinweis, kein Fehler) */
    unrecordedPool2: (count: number, names: string) =>
      count === 1
        ? `Hinweis: 1 Person aus Pool 2 ist bei der Käufer-Niederlassung noch nicht erfasst, weder auf einer Stelle noch als Besetzungsvorschlag noch im Pool (${names}).`
        : `Hinweis: ${count} Personen aus Pool 2 sind bei der Käufer-Niederlassung noch nicht erfasst, weder auf einer Stelle noch als Besetzungsvorschlag noch im Pool (${names}).`,
  },
}

export const en: typeof de = {
  labels: {
    retained: 'Remains at Bank SE',
    transferred: 'Transfer to the buyer branch',
    pool1: 'Pool 1 (Bank SE): retention unresolved',
    pool2: 'Pool 2: transfer without a Day 1 position',
    departed: 'Actual departure',
    conflict: 'Double assignment',
    lost: 'Not assigned (lost)',
  },

  basis: {
    retained: 'Remains at Bank SE (§ 99 BetrVG in the case of a transfer or regrading)',
    transferred: 'Transfer (§ 613a BGB) → § 99 BetrVG grading at the buyer branch, preserve acquired rights',
    pool1: 'Pool 1: review continued employment and social plan (§§ 102, 111, 112 BetrVG)',
    pool1Objected: 'Objection (§ 613a para. 6 BGB): stays at Bank SE, protection against dismissal, Pool 1',
    pool2: 'Transfer planned, still without a Day 1 position at the buyer branch: assign a position',
    pool2Proposal:
      'Transfer planned, staffing proposal available, still without a Day 1 position at the buyer branch: accept the proposal',
    departed: (reason: string) => `${reason}: orderly departure`,
    departedUnknown: 'Orderly departure',
    conflict: 'Double assignment: clarify where the person works',
    lost: 'No assignment: record a pool or a departure',
  },

  reasons: {
    retirement: 'Retirement',
    partial_retirement: 'Partial retirement',
    termination_agreement: 'Termination agreement',
    resignation: 'Resignation',
    other: 'Other',
  },

  warnings: {
    lost: (count: number, names: string) =>
      count === 1
        ? `⚠ Conservation rule violated: 1 head of the current state is not assigned to any target position, pool or departure (lost head: ${names}). Record a pool or a departure.`
        : `⚠ Conservation rule violated: ${count} heads of the current state are not assigned to any target position, pool or departure (lost heads: ${names}). Record a pool or a departure.`,
    conflict: (count: number, names: string) =>
      count === 1
        ? `⚠ Double assignment: 1 person is assigned in the target state to both Bank SE and the buyer branch (${names}). Clarify where the person works.`
        : `⚠ Double assignment: ${count} persons are assigned in the target state to both Bank SE and the buyer branch (${names}). Clarify where each of them works.`,
    objectedAtBuyer: (count: number, names: string) =>
      count === 1
        ? `Note: 1 person has objected to the transfer (§ 613a para. 6 BGB) but is still recorded at the buyer branch, in a position, as a staffing proposal or as a pool entry (${names}). The person stays at Bank SE (Pool 1): clean up the buyer branch data.`
        : `Note: ${count} persons have objected to the transfer (§ 613a para. 6 BGB) but are still recorded at the buyer branch, in a position, as a staffing proposal or as a pool entry (${names}). They stay at Bank SE (Pool 1): clean up the buyer branch data.`,
    objectedOnlyAtBuyer: (count: number, names: string) =>
      count === 1
        ? `Note: for 1 person the objection to the transfer (§ 613a para. 6 BGB) is recorded only at the buyer branch (${names}). It takes effect at Bank SE: choose “Record at Bank SE” in the buyer branch pool.`
        : `Note: for ${count} persons the objection to the transfer (§ 613a para. 6 BGB) is recorded only at the buyer branch (${names}). It takes effect at Bank SE: choose “Record at Bank SE” in the buyer branch pool.`,
    unrecordedPool2: (count: number, names: string) =>
      count === 1
        ? `Note: 1 person from Pool 2 is not yet recorded at the buyer branch, neither in a position nor as a staffing proposal nor in the pool (${names}).`
        : `Note: ${count} persons from Pool 2 are not yet recorded at the buyer branch, neither in a position nor as a staffing proposal nor in the pool (${names}).`,
  },
}

export const fr: typeof de = {
  labels: {
    retained: 'Maintien chez Bank SE',
    transferred: 'Transfert vers la succursale de l’acquéreur',
    pool1: 'Pool 1 (Bank SE)\u00A0: maintien non résolu',
    pool2: 'Pool 2\u00A0: transfert sans poste au Jour 1',
    departed: 'Départ effectif',
    conflict: 'Double affectation',
    lost: 'Non affecté (perdu)',
  },

  basis: {
    retained: 'Maintien chez Bank SE (§ 99 BetrVG en cas de mutation ou de reclassement)',
    transferred:
      'Transfert (§ 613a BGB) → § 99 BetrVG classement auprès de la succursale de l’acquéreur, préserver les droits acquis',
    pool1: 'Pool 1\u00A0: examiner le maintien dans l’emploi et le plan social (§§ 102, 111, 112 BetrVG)',
    pool1Objected: 'Opposition (§ 613a al. 6 BGB)\u00A0: reste chez Bank SE, protection contre le licenciement, Pool 1',
    pool2: 'Transfert prévu, pas encore de poste au Jour 1 auprès de la succursale de l’acquéreur\u00A0: affecter un poste',
    pool2Proposal:
      'Transfert prévu, proposition d’affectation disponible, pas encore de poste au Jour 1 auprès de la succursale de l’acquéreur\u00A0: accepter la proposition',
    departed: (reason: string) => `${reason}\u00A0: départ organisé`,
    departedUnknown: 'Départ organisé',
    conflict: 'Double affectation\u00A0: déterminer où la personne travaille',
    lost: 'Aucune affectation\u00A0: saisir un pool ou un départ',
  },

  reasons: {
    retirement: 'Retraite',
    partial_retirement: 'Retraite progressive',
    termination_agreement: 'Rupture conventionnelle',
    resignation: 'Démission',
    other: 'Autre',
  },

  warnings: {
    lost: (count: number, names: string) =>
      count < 2
        ? `⚠ Règle de conservation violée\u00A0: 1 tête de la situation actuelle n’est affectée ni à un poste cible, ni à un pool, ni à un départ (tête perdue\u00A0: ${names}). Saisir un pool ou un départ.`
        : `⚠ Règle de conservation violée\u00A0: ${count} têtes de la situation actuelle ne sont affectées ni à un poste cible, ni à un pool, ni à un départ (têtes perdues\u00A0: ${names}). Saisir un pool ou un départ.`,
    conflict: (count: number, names: string) =>
      count < 2
        ? `⚠ Double affectation\u00A0: 1 personne est affectée dans la situation cible à la fois à Bank SE et à la succursale de l’acquéreur (${names}). Déterminer où la personne travaille.`
        : `⚠ Double affectation\u00A0: ${count} personnes sont affectées dans la situation cible à la fois à Bank SE et à la succursale de l’acquéreur (${names}). Déterminer où chacune travaille.`,
    objectedAtBuyer: (count: number, names: string) =>
      count < 2
        ? `Remarque\u00A0: 1 personne s’est opposée au transfert (§ 613a al. 6 BGB) mais figure encore auprès de la succursale de l’acquéreur, sur un poste, comme proposition d’affectation ou comme entrée de pool (${names}). La personne reste chez Bank SE (Pool 1)\u00A0: corriger les données de la succursale de l’acquéreur.`
        : `Remarque\u00A0: ${count} personnes se sont opposées au transfert (§ 613a al. 6 BGB) mais figurent encore auprès de la succursale de l’acquéreur, sur un poste, comme proposition d’affectation ou comme entrée de pool (${names}). Elles restent chez Bank SE (Pool 1)\u00A0: corriger les données de la succursale de l’acquéreur.`,
    objectedOnlyAtBuyer: (count: number, names: string) =>
      count < 2
        ? `Remarque\u00A0: pour 1 personne, l’opposition au transfert (§ 613a al. 6 BGB) n’est saisie qu’auprès de la succursale de l’acquéreur (${names}). Elle produit ses effets chez Bank SE\u00A0: choisir «\u00A0Saisir chez Bank SE\u00A0» dans le pool de la succursale de l’acquéreur.`
        : `Remarque\u00A0: pour ${count} personnes, l’opposition au transfert (§ 613a al. 6 BGB) n’est saisie qu’auprès de la succursale de l’acquéreur (${names}). Elle produit ses effets chez Bank SE\u00A0: choisir «\u00A0Saisir chez Bank SE\u00A0» dans le pool de la succursale de l’acquéreur.`,
    unrecordedPool2: (count: number, names: string) =>
      count < 2
        ? `Remarque\u00A0: 1 personne du Pool 2 n’est pas encore saisie auprès de la succursale de l’acquéreur, ni sur un poste, ni comme proposition d’affectation, ni dans le pool (${names}).`
        : `Remarque\u00A0: ${count} personnes du Pool 2 ne sont pas encore saisies auprès de la succursale de l’acquéreur, ni sur un poste, ni comme proposition d’affectation, ni dans le pool (${names}).`,
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = NO_EXEMPTIONS
