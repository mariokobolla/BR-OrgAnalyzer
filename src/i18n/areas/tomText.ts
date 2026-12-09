import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * Texte aus tom.ts: Hinweis zu Betriebsänderung und Sozialplan, Bezeichnungen der Überführungs-Modi, Warnhinweis und die
 * Hinweise zur Überführung ins SOLL. Die deutsche Fassung muss den bisherigen Texten Zeichen für Zeichen entsprechen (die
 * Beschlussvorlage nutzt sie); die Zusätze zum TSA (`alert.tsa`, `balance.tsa`, `notes.tsaBound`, `notes.roundedTsa`) erscheinen
 * nur, wenn ein Funktionsblock TSA-Kapazität hat. Nicht hier stehen die Hinweise der Personen im Pool: Sie werden in den Daten
 * gespeichert und bleiben immer Deutsch, siehe tom.ts. Die vorgeschlagenen Bezeichnungen neuer und abgeleiteter Funktionsblöcke
 * (`defaults`) folgen dagegen der Sprache beim Anlegen.
 */
export const de = {
  /** Hinweis zu Betriebsänderung und Sozialplan im TOM (Oberfläche und Beschlussvorlage) */
  alert: {
    title: 'Betriebsänderung / Sozialplan prüfen (§§ 111, 112 BetrVG, § 95 Auswahlrichtlinien)',
    /** Überschrift und Aussage zu einem Text */
    text: (title: string, detail: string) => `${title}: ${detail}`,
    detail: (istFte: string, keepFte: string, cutFte: string, transferFte: string) =>
      `Den ${istFte} IST-FTE stehen nur ${keepFte} Verbleib-FTE in Bank SE gegenüber ` +
      `(${cutFte} Abbau, ${transferFte} Übergang § 613a). ` +
      'Ein erzwungenes Bewerbungsverfahren ersetzt keine Sozialauswahl (§ 1 Abs. 3 KSchG).',
    unassigned: (fte: string) => `Noch keinem Ziel zugeordnet: ${fte} FTE.`,
    overAssigned: (fte: string) => `Mehr zugeordnet als im IST vorhanden: ${fte} FTE.`,
    /** Köpfe statt FTE: Wegen Teilzeit sind mehr Köpfe als FTE von Abbau oder Übergang betroffen */
    heads: (parts: string) =>
      `Wegen Teilzeit sind mehr Köpfe als FTE betroffen: ${parts}. ` +
      'Das Arbeitsrecht zählt Köpfe, nicht FTE (§ 111 BetrVG, § 17 KSchG).',
    headsCut: (persons: string, fte: string) => `${persons} im Abbau (${fte} FTE)`,
    headsTransfer: (persons: string, fte: string) => `${persons} im Übergang (${fte} FTE)`,
    /** Verbindet Abbau und Übergang, wenn beide vorkommen */
    and: (first: string, second: string) => `${first} und ${second}`,
    /** Zusatz, wenn das TOM TSA-Kapazität enthält: Ein Teil der Verbleib-FTE ist nur befristet gebunden */
    tsa: (fte: string) =>
      `Von den Verbleib-FTE sind ${fte} FTE nur befristet für das TSA gebunden; danach entfällt der Bedarf (Stranded Capacity).`,
  },

  /** „3 Personen“ bzw. „1 Person“ */
  persons: (amount: number) => `${amount} ${amount === 1 ? 'Person' : 'Personen'}`,

  /** Bezeichnungen der Modi bei „In SOLL-Organisation & Pool überführen“, in der Reihenfolge der Auswahl */
  modes: {
    affectedToPool: 'Betroffene Blöcke neutral in den Pool (Empfohlen)',
    preserve: 'Bestand vorläufig fortschreiben (Listenreihenfolge)',
    tabulaRasa: 'Komplett Tabula Rasa (alle Nicht-Führungskräfte in Pool)',
  },

  /** Warnhinweis zu „Bestand vorläufig fortschreiben“: Die Zuordnung folgt nur der Reihenfolge im Organigramm */
  preserveWarning: 'Technischer Vorschlag nach Listenreihenfolge – ersetzt keine Sozialauswahl / § 613a-Zuordnung!',

  /** Stand der Planung eines Funktionsblocks (Symbol, Mengen in FTE) */
  balance: {
    balanced: '✓ Ausgeglichen',
    cut: (fte: string) => `⚠ −${fte} FTE Abbau`,
    transfer: (fte: string) => `⇄ ${fte} FTE Übergang § 613a`,
    mismatchOpen: (fte: string) => `⚡ Unstimmige Summe (${fte} FTE offen)`,
    mismatchExcess: (fte: string) => `⚡ Unstimmige Summe (${fte} FTE zu viel)`,
    /** Geplanter Aufbau, hinter dem Stand durch ein Leerzeichen getrennt */
    growth: (fte: string) => `· +${fte} FTE Aufbau`,
    /** Für das TSA gebundene Kapazität (Übergangsdienstleistungsvertrag), hinter dem Stand durch ein Leerzeichen getrennt */
    tsa: (fte: string) => `· TSA ${fte} FTE`,
  },

  /** Hinweise nach „In SOLL überführen“ (nur Oberfläche; die Hinweise der Personen im Pool bleiben Deutsch) */
  notes: {
    staleSources: (name: string) =>
      `Funktionsblock „${name}“: Stellen des IST fehlen oder sind schon zugeordnet. Das TOM ggf. neu ableiten.`,
    unassigned: (name: string, fte: string) =>
      `Funktionsblock „${name}“: ${fte} FTE sind keinem Ziel zugeordnet und gelten als Abbau.`,
    overAssigned: (name: string, fte: string) =>
      `Funktionsblock „${name}“: ${fte} FTE mehr zugeordnet als im IST vorhanden.`,
    partTime: (name: string, persons: string, fte: string) =>
      `Funktionsblock „${name}“: Wegen Teilzeit sind mehr Köpfe als FTE betroffen – ${persons} ` +
      `(${fte} FTE) kommen in den Pool.`,
    rounded: (name: string, seats: string, keep: string) =>
      `Funktionsblock „${name}“: Auf ganze Stellen gerundet – ${seats} statt ${keep} FTE Verbleib.`,
    /** Wie `rounded`, wenn der Block TSA-Kapazität hat: Der Verbleib umfasst dann auch die für das TSA gebundenen FTE */
    roundedTsa: (name: string, seats: string, keep: string) =>
      `Funktionsblock „${name}“: Auf ganze Stellen gerundet – ${seats} statt ${keep} FTE Verbleib einschließlich TSA.`,
    /** Die für das TSA gebundenen FTE sind nur bis zum Ende der Laufzeit gebunden (`months` = letzter Monat) */
    tsaBound: (name: string, fte: string, months: string) =>
      `Funktionsblock „${name}“: ${fte} FTE sind nur für die Dauer des TSA gebunden (bis Monat ${months}); ` +
      'danach droht ungenutzte Kapazität (Stranded Capacity).',
    noneAffected:
      'Kein Funktionsblock mit Personen wird verkleinert, geteilt oder übergeben: Alle Personen bleiben auf ihren Stellen.',
    affected: (names: string) =>
      `Betroffene Funktionsblöcke (alle Personen neutral im Pool, keine Vorauswahl): ${names}. ` +
      'Die Vakanzen liegen auf Stellen dieser Blöcke in der Reihenfolge des Organigramms; wer sie besetzt, steht noch aus. ' +
      'In den übrigen Funktionsblöcken bleiben alle Personen auf ihren Stellen.',
    /** Name eines Funktionsblocks in einer Aufzählung */
    quoted: (name: string) => `„${name}“`,
  },

  /**
   * Bezeichnungen, die die Oberfläche beim Anlegen oder Ableiten von Funktionsblöcken vorschlägt (`newCapability`,
   * `reverseEngineerTom`, `functionCore`). Sie folgen der Sprache beim Anlegen und sind danach Daten des Nutzers; die Kennung,
   * die Gruppierung und die Zahlen der Blöcke hängen nicht von der Sprache ab.
   */
  defaults: {
    /** Von Hand angelegter Funktionsblock */
    newBlock: 'Neuer Funktionsblock',
    /** Block der Führungsstellen einer Abteilung; ohne Abteilung (leer) steht nur die Bezeichnung */
    leadBlock: (department: string) => `Steuerung & Führung${department === '' ? '' : ` ${department}`}`,
    /** Stellen ohne verwertbare Bezeichnung */
    untitledBlock: 'Ohne Bezeichnung',
  },
}

export const en: typeof de = {
  alert: {
    // Wortlaut wie auf den Folien (pptx/en.ts, `tom`)
    title: 'Operational change (Betriebsänderung) / social plan to be reviewed (§§ 111, 112 BetrVG, § 95 selection guidelines)',
    text: (title: string, detail: string) => `${title}: ${detail}`,
    detail: (istFte: string, keepFte: string, cutFte: string, transferFte: string) =>
      `The ${istFte} current FTE are matched by only ${keepFte} remaining FTE at Bank SE ` +
      `(${cutFte} reduction, ${transferFte} transfer § 613a). ` +
      'A forced application procedure does not replace social selection (§ 1 para. 3 KSchG).',
    unassigned: (fte: string) => `Not yet assigned to a target: ${fte} FTE.`,
    overAssigned: (fte: string) => `More assigned than available in the current state: ${fte} FTE.`,
    heads: (parts: string) =>
      `Because of part-time work, more heads than FTE are affected: ${parts}. ` +
      'Labour law counts heads, not FTE (§ 111 BetrVG, § 17 KSchG).',
    headsCut: (persons: string, fte: string) => `${persons} in reduction (${fte} FTE)`,
    headsTransfer: (persons: string, fte: string) => `${persons} in transfer (${fte} FTE)`,
    and: (first: string, second: string) => `${first} and ${second}`,
    tsa: (fte: string) =>
      `Of the remaining FTE, ${fte} FTE are tied up only temporarily for the TSA; once it has ended, the demand ceases (stranded capacity).`,
  },

  persons: (amount: number) => `${amount} ${amount === 1 ? 'person' : 'persons'}`,

  modes: {
    affectedToPool: 'Place affected blocks neutrally in the pool (Recommended)',
    preserve: 'Carry the existing staff forward provisionally (list order)',
    tabulaRasa: 'Apply a complete tabula rasa (all non-managers into the pool)',
  },

  preserveWarning: 'Technical proposal based on list order – does not replace social selection / § 613a assignment!',

  balance: {
    balanced: '✓ Balanced',
    cut: (fte: string) => `⚠ −${fte} FTE reduction`,
    transfer: (fte: string) => `⇄ ${fte} FTE transfer § 613a`,
    mismatchOpen: (fte: string) => `⚡ Sum mismatch (${fte} FTE open)`,
    mismatchExcess: (fte: string) => `⚡ Sum mismatch (${fte} FTE too much)`,
    growth: (fte: string) => `· +${fte} FTE build-up`,
    tsa: (fte: string) => `· TSA ${fte} FTE`,
  },

  notes: {
    staleSources: (name: string) =>
      `Functional block “${name}”: positions of the current state are missing or have already been assigned. Derive the TOM again if necessary.`,
    unassigned: (name: string, fte: string) =>
      `Functional block “${name}”: ${fte} FTE are not assigned to any target and count as reduction.`,
    overAssigned: (name: string, fte: string) =>
      `Functional block “${name}”: ${fte} FTE more assigned than available in the current state.`,
    partTime: (name: string, persons: string, fte: string) =>
      `Functional block “${name}”: because of part-time work, more heads than FTE are affected – ${persons} ` +
      `(${fte} FTE) go into the pool.`,
    rounded: (name: string, seats: string, keep: string) =>
      `Functional block “${name}”: rounded to whole positions – ${seats} instead of ${keep} FTE remaining.`,
    roundedTsa: (name: string, seats: string, keep: string) =>
      `Functional block “${name}”: rounded to whole positions – ${seats} instead of ${keep} FTE remaining, including TSA.`,
    tsaBound: (name: string, fte: string, months: string) =>
      `Functional block “${name}”: ${fte} FTE are tied up for the duration of the TSA only (until month ${months}); ` +
      'afterwards there is a risk of unused capacity (stranded capacity).',
    noneAffected:
      'No functional block with people is reduced, split or transferred: everyone stays in their current positions.',
    affected: (names: string) =>
      `Affected functional blocks (all people placed neutrally in the pool, no pre-selection): ${names}. ` +
      'The vacancies are on positions of these blocks in org chart order; who fills them is still open. ' +
      'In the remaining functional blocks, everyone stays in their current positions.',
    quoted: (name: string) => `“${name}”`,
  },

  defaults: {
    newBlock: 'New functional block',
    leadBlock: (department: string) => `Steering & leadership${department === '' ? '' : ` ${department}`}`,
    untitledBlock: 'Untitled',
  },
}

export const fr: typeof de = {
  alert: {
    // Wortlaut wie auf den Folien (pptx/fr.ts, `tom`)
    title:
      'Vérifier la modification d’exploitation (Betriebsänderung) / le plan social (§§ 111, 112 BetrVG, § 95 critères de sélection)',
    text: (title: string, detail: string) => `${title}\u00A0: ${detail}`,
    detail: (istFte: string, keepFte: string, cutFte: string, transferFte: string) =>
      `Aux ${istFte} ETP actuels ne correspondent que ${keepFte} ETP maintenus chez Bank SE ` +
      `(${cutFte} réduction, ${transferFte} transfert § 613a). ` +
      'Une procédure de candidature imposée ne remplace pas la sélection sociale (§ 1 al. 3 KSchG).',
    unassigned: (fte: string) => `Non encore affectés à une cible\u00A0: ${fte} ETP.`,
    overAssigned: (fte: string) => `Plus d’ETP affectés qu’il n’en existe dans la situation actuelle\u00A0: ${fte} ETP.`,
    heads: (parts: string) =>
      `En raison du temps partiel, davantage de personnes que d’ETP sont concernées\u00A0: ${parts}. ` +
      'Le droit du travail compte les têtes, pas les ETP (§ 111 BetrVG, § 17 KSchG).',
    headsCut: (persons: string, fte: string) => `${persons} en réduction (${fte} ETP)`,
    headsTransfer: (persons: string, fte: string) => `${persons} en transfert (${fte} ETP)`,
    and: (first: string, second: string) => `${first} et ${second}`,
    tsa: (fte: string) =>
      `Sur les ETP maintenus, ${fte} ETP ne sont mobilisés que temporairement pour le TSA\u00A0; à son terme, le besoin disparaît (capacité résiduelle, «\u00A0stranded capacity\u00A0»).`,
  },

  persons: (amount: number) => `${amount} ${amount < 2 ? 'personne' : 'personnes'}`,

  modes: {
    affectedToPool: 'Placer les blocs concernés de façon neutre dans le pool (Recommandé)',
    preserve: 'Reconduire provisoirement l’effectif existant (ordre de la liste)',
    tabulaRasa: 'Appliquer une tabula rasa complète (tout le personnel hors encadrement dans le pool)',
  },

  preserveWarning:
    'Proposition technique selon l’ordre de la liste – ne remplace ni la sélection sociale ni l’affectation au titre du § 613a\u00A0!',

  balance: {
    balanced: '✓ Équilibré',
    cut: (fte: string) => `⚠ −${fte} ETP de réduction`,
    transfer: (fte: string) => `⇄ ${fte} ETP en transfert § 613a`,
    mismatchOpen: (fte: string) => `⚡ Somme incohérente (${fte} ETP non affectés)`,
    mismatchExcess: (fte: string) => `⚡ Somme incohérente (${fte} ETP en trop)`,
    growth: (fte: string) => `· +${fte} ETP de création`,
    tsa: (fte: string) => `· TSA ${fte} ETP`,
  },

  notes: {
    staleSources: (name: string) =>
      `Bloc fonctionnel «\u00A0${name}\u00A0»\u00A0: des postes de la situation actuelle sont manquants ou déjà affectés. Dérivez à nouveau le TOM si nécessaire.`,
    unassigned: (name: string, fte: string) =>
      `Bloc fonctionnel «\u00A0${name}\u00A0»\u00A0: ${fte} ETP ne sont affectés à aucune cible et comptent comme réduction.`,
    overAssigned: (name: string, fte: string) =>
      `Bloc fonctionnel «\u00A0${name}\u00A0»\u00A0: ${fte} ETP de plus sont affectés qu’il n’en existe dans la situation actuelle.`,
    partTime: (name: string, persons: string, fte: string) =>
      `Bloc fonctionnel «\u00A0${name}\u00A0»\u00A0: en raison du temps partiel, davantage de têtes que d’ETP sont concernées – ${persons} ` +
      `(${fte} ETP) passent dans le pool.`,
    rounded: (name: string, seats: string, keep: string) =>
      `Bloc fonctionnel «\u00A0${name}\u00A0»\u00A0: arrondi à des postes entiers – ${seats} au lieu de ${keep} ETP maintenus.`,
    roundedTsa: (name: string, seats: string, keep: string) =>
      `Bloc fonctionnel «\u00A0${name}\u00A0»\u00A0: arrondi à des postes entiers – ${seats} au lieu de ${keep} ETP maintenus, TSA inclus.`,
    tsaBound: (name: string, fte: string, months: string) =>
      `Bloc fonctionnel «\u00A0${name}\u00A0»\u00A0: ${fte} ETP ne sont mobilisés que pour la durée du TSA (jusqu’au mois ${months})\u00A0; ` +
      'ensuite, il existe un risque de capacité inutilisée (capacité résiduelle, «\u00A0stranded capacity\u00A0»).',
    noneAffected:
      'Aucun bloc fonctionnel comportant des personnes n’est réduit, scindé ou transféré\u00A0: toutes les personnes restent sur leurs postes.',
    affected: (names: string) =>
      `Blocs fonctionnels concernés (toutes les personnes placées de façon neutre dans le pool, sans présélection)\u00A0: ${names}. ` +
      'Les postes vacants se trouvent parmi les postes de ces blocs, selon l’ordre de l’organigramme\u00A0; qui les occupera reste à décider. ' +
      'Dans les autres blocs fonctionnels, toutes les personnes restent sur leurs postes.',
    quoted: (name: string) => `«\u00A0${name}\u00A0»`,
  },

  defaults: {
    newBlock: 'Nouveau bloc fonctionnel',
    leadBlock: (department: string) => `Pilotage et direction${department === '' ? '' : ` ${department}`}`,
    untitledBlock: 'Sans intitulé',
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = {
  // Reine Vorlagen im Englischen wie im Deutschen: „Überschrift: Aussage“ (im Französischen steht ein geschütztes Leerzeichen
  // davor) und die Angabe „· TSA 2,0 FTE“ (TSA ist ein Kürzel; im Französischen steht „ETP“)
  sameAsGerman: { en: ['alert.text', 'balance.tsa'], fr: [] },
  placeholders: [],
  samples: {},
}
