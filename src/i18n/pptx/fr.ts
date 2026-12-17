import type { SlideTexts } from './de.ts'

/**
 * Französische Folientexte (Dokumentsprache fr-FR). Typografie: vor „:“ und „;“ sowie innerhalb von « » steht ein geschütztes
 * Leerzeichen (\u00A0), damit Satzzeichen nie allein am Zeilenanfang stehen. Gesetzesverweise bleiben deutsch („§ 99 BetrVG“),
 * deutsche Fachbegriffe stehen in Klammern („Regelungsabrede“, „Betriebsänderung“). Die Einheit FTE heißt hier ETP.
 */
export const fr: SlideTexts = {
  document: {
    title: (subject: string) => `${subject} – Organigramme`,
    subject: 'Organigramme actuel/cible',
    untitled: 'Réorganisation',
    asOf: (date: string) => `État au ${date}`,
  },

  objects: {
    title: 'Titre',
    project: 'Projet',
    path: 'Chemin',
    rule: 'Séparateur',
    footer: 'Pied de page',
    connector: 'Connecteur',
    legend: 'Légende',
    heading: 'Intertitre',
    notice: 'Remarque',
    table: 'Tableau',
    position: (id: string) => `Poste ${id}`,
    person: (number: number, pool: number) => `Personne ${number} Pool ${pool}`,
    pool: (pool: number) => `Pool ${pool}`,
    poolDescription: (pool: number) => `Pool ${pool} description`,
    poolEmpty: (pool: number) => `Pool ${pool} vide`,
  },

  org: {
    ist: 'Organigramme actuel',
    soll: 'Organigramme cible',
    detail: (name: string) => `${name} – détail`,
    overview: (name: string) => `${name} – vue d’ensemble`,
    root: 'Ensemble de l’organisation',
    part: (index: number, count: number) => ` · partie ${index}/${count}`,
    emptyIstTransition:
      'Aucune situation actuelle saisie (mandat transitoire, § 21a BetrVG)\u00A0: le nouvel employeur n’a pas encore de situation actuelle.',
    emptyIst: 'Aucun poste n’est saisi dans la situation actuelle.',
    emptySoll: 'Aucun poste n’est saisi dans la situation cible.',
    detailLink: (slide: number) => `→ Détail\u00A0: diapositive ${slide}`,
    detailTooltip: (slide: number) => `Aller à la diapositive ${slide}`,
  },

  legend: {
    title: 'Légende\u00A0:',
    kinds: {
      obs: 'Conflit OBS (Regelungsabrede)',
      notBr: 'Poste hors compétence du BR',
      vacant: 'Poste vacant',
      outside: 'Modification hors compétence du BR',
      NEUE_STELLE_93: 'Poste vacant / nouveau poste (§ 93 BetrVG)',
      ZUGANG_99: 'Embauche / arrivée (§ 99 BetrVG)',
      VERSETZUNG_99: 'Mutation (§ 99 BetrVG)',
      HOEHERGRUPPIERUNG: 'Reclassement à la hausse (§ 99 BetrVG)',
      RUECKGRUPPIERUNG: 'Reclassement à la baisse (§ 99 BetrVG)',
      EINGRUPPIERUNG: 'Classement / reclassement (§ 99 BetrVG)',
      FREMDPERSONAL_92: 'Personnel externe (§ 92 BetrVG)',
      WEGFALL: 'Affectation précédente supprimée',
      STELLENAENDERUNG: 'Poste modifié',
      FUEHRUNGSSPANNE: 'Périmètre d’encadrement critique',
    },
  },

  tile: {
    vacant: 'Vacant',
    shared: 'Poste partagé',
    free: (share: string) => `${share} libre`,
    occupiedFree: (occupied: string, free: string) => `${occupied} occupé · ${free} libre`,
    fteUnit: 'ETP',
    executive: 'CD',
  },

  badge: {
    obs: 'Conflit OBS',
    transfer: 'Mutation § 99',
    higher: (from: string, to: string) => `Reclass. à la hausse ${from}→${to}`,
    lower: (from: string, to: string) => `Reclass. à la baisse ${from}→${to}`,
    regrade: (from: string, to: string) => `Reclassement ${from}→${to}`,
    noGrade: 'sans',
    vacancyNew: 'Nouveau poste § 93',
    vacancyFreed: 'Poste libéré § 93',
    vacancyChanged: 'Vacance modifiée § 93',
    partVacancy: 'Vacance partielle § 93',
    partVacancyShare: (share: string) => `Vacance partielle ${share} § 93`,
    arrival: 'Embauche § 99',
    executive: 'Information § 105',
    span: (directReports: number) => `Subordonnés directs ${directReports}`,
    removed: 'Affectation supprimée',
    external: 'Personnel externe § 92',
    changed: 'Poste modifié',
    pool: 'Pool de collaborateurs',
    outside: (labels: string) => `hors BR\u00A0: ${labels}`,
  },

  pool: {
    title: 'Pool de collaborateurs dans la situation cible',
    counts: (pool1: number, pool2: number) => `Pool 1\u00A0: ${pool1} · Pool 2\u00A0: ${pool2} personnes`,
    page: (page: number, pages: number) => ` · page ${page}/${pages}`,
    title1: 'Pool 1\u00A0: Sans poste / maintien non résolu (ancien employeur)',
    title2: 'Pool 2\u00A0: Transfert au nouvel employeur (§ 613a BGB)',
    description1:
      'Compte intégralement pour la réduction d’effectifs (§ 111 BetrVG) et le maintien dans l’emploi (§ 102 al. 3 n° 3 BetrVG). ' +
      'Y compris les personnes ayant fait opposition au transfert (§ 613a al. 6 BGB).',
    description2:
      'Pas de réduction d’effectifs\u00A0: le transfert est prévu à titre de documentation pour l’accord d’intérêts ' +
      '(Interessenausgleich). Une opposition (§ 613a al. 6 BGB) fait passer la personne dans le Pool 1.',
    none: 'Aucune personne',
    objection: 'Opposition § 613a al. 6',
    consent: {
      pending: 'Ouvert – opposition encore possible',
      no_objection: 'Pas d’opposition (délai expiré)',
      consented: 'Renonciation à l’opposition déclarée',
    },
    deadline: (date: string) => `Opposition possible jusqu’au ${date}`,
    former: (former: string) => `précédemment ${former}`,
    noTitle: 'sans intitulé',
    targetPosition: (id: string) => `Poste cible ${id}`,
    retentionOpen: 'Maintien non résolu',
  },

  meta: {
    division: (value: string) => `Domaine\u00A0: ${value}`,
    meeting: (date: string) => `Réunion\u00A0: ${date}`,
    agendaPrefix: 'Point',
    agendaStart: /^(?:top|point)\b/i,
    transitionMandate: 'Mandat transitoire (§ 21a BetrVG, jusqu’à 6 mois)',
  },

  summary: {
    title: 'Synthèse de direction',
    continued: 'Synthèse de direction (suite)',
    columnCheck: 'Point de contrôle',
    columnResult: 'Résultat',
    none: 'néant',
    seeSection: (section: number) => `voir le modèle de décision, section ${section}`,
    labels: {
      scope: 'Périmètre',
      jurisdiction: 'Périmètre de compétence du comité d’entreprise (BR)',
      consent: 'Mesures soumises à accord (§ 99 BetrVG)',
      vacancies: 'Vacances nouvelles ou modifiées (vérifier la publication interne, § 93 BetrVG)',
      spans: (max: number) => `Périmètres d’encadrement critiques (plus de ${max} subordonnés directs)`,
      hints: 'Autres points de contrôle (suppressions, postes modifiés, personnel externe)',
      executive: 'Cadres dirigeants – information selon le § 105 BetrVG',
      pool: 'Pool de collaborateurs (sans poste / maintien non résolu)',
      staffReduction: 'Réduction d’effectifs\u00A0: demandes de maintien (valeur indicative § 111 BetrVG)',
      tom: 'Bilan TOM et ETP (vue macro)',
      governance: 'Contrôle de la gouvernance interne de la banque (règles de compétence, non bloquant)',
      obs: 'Conflit avec l’accord de groupe (Regelungsabrede, OBS Sarrebruck)',
      outside: 'Modifications hors compétence du BR (à titre d’information)',
    },
    count: {
      position: (n: number) => `${n} ${n < 2 ? 'poste' : 'postes'}`,
      case: (n: number) => `${n} cas`,
      transfer: (n: number) => `${n} ${n < 2 ? 'mutation' : 'mutations'}`,
      higher: (n: number) => `${n} ${n < 2 ? 'reclassement à la hausse' : 'reclassements à la hausse'}`,
      lower: (n: number) => `${n} ${n < 2 ? 'reclassement à la baisse' : 'reclassements à la baisse'}`,
      regrade: (n: number) => `${n} ${n < 2 ? 'autre classement/reclassement' : 'autres classements/reclassements'}`,
      arrival: (n: number) => `${n} ${n < 2 ? 'embauche/arrivée' : 'embauches/arrivées'}`,
      person: (n: number) => `${n} ${n < 2 ? 'personne' : 'personnes'}`,
      vacancy: (n: number) => `${n} ${n < 2 ? 'vacance non pourvue' : 'vacances non pourvues'}`,
      partVacancy: (n: number) => `${n} ${n < 2 ? 'vacance partielle' : 'vacances partielles'}`,
      inquiry: (n: number) => `${n} ${n < 2 ? 'demande de maintien' : 'demandes de maintien'}`,
      note: (n: number) => `${n} ${n < 2 ? 'remarque' : 'remarques'}`,
      warning: (n: number) => `${n} ${n < 2 ? 'avertissement' : 'avertissements'}`,
      head: (n: number) => `${n} ${n < 2 ? 'tête' : 'têtes'}`,
      measure: (n: number) => `${n} ${n < 2 ? 'mesure' : 'mesures'}`,
    },
    scope: (positions: string, positionsBefore: number) => `${positions} dans la situation cible (actuelle\u00A0: ${positionsBefore})`,
    jurisdiction: (positions: string, locations: string) => `${positions} sur les sites ${locations}`,
    consent: (cases: string, parts: string) => `${cases} (${parts})`,
    executive: (measures: string, seeSection: string) => `${measures} – ${seeSection}`,
    poolTransfers: (persons: string) => `${persons} avec transfert prévu selon le § 613a BGB`,
    poolObjections: (persons: string) => `${persons} avec opposition selon le § 613a al. 6 BGB`,
    poolDetail: (parts: string) => ` (dont ${parts})`,
    poolText: (persons: string, detail: string, seeSection: string) =>
      `${persons} sans poste, maintien non résolu${detail} – ${seeSection}`,
    poolOpenJoin: ' et ',
    poolContinued: (text: string, open: string) =>
      `${text}\u00A0; vérifier le maintien dans l’emploi\u00A0: ${open} dans la situation cible`,
    staffReduction: (inquiries: string, threshold: number, status: string) => `${inquiries} sur ${threshold} – ${status}`,
    staffReductionReached: 'Valeur indicative atteinte\u00A0: vérifier la modification d’exploitation (§§ 111 s. BetrVG)',
    staffReductionBelow: 'Valeur indicative non atteinte',
    governance: (notes: string, warnings: string, seeSection: string) => `${notes}${warnings} – ${seeSection}`,
    governanceWarnings: (warnings: string) => ` (dont ${warnings})`,
    tomKeep: (fte: string) => `Maintien chez Bank SE ${fte}`,
    tomTsa: (fte: string) => `ETP TSA ${fte}`,
    tomTransfer: (fte: string) => `Transfert § 613a ${fte}`,
    tomCut: (fte: string) => `Réduction ${fte}`,
    tomBuild: (fte: string) => `Création ${fte}`,
    tomHeads: (heads: string) => ` (${heads})`,
    tom: (istFte: string, heads: string, parts: string, seeSection: string) => `Actuel ${istFte} ETP${heads} → ${parts} – ${seeSection}`,
    obsConflicts: (n: number) => `${n} – voir le point d’attention juridique`,
  },

  tom: {
    title: 'Bilan TOM et ETP',
    subtitle: 'Vue macro des blocs fonctionnels en ETP (§§ 111, 112 BetrVG, § 613a BGB)',
    continued: ' · suite',
    columns: {
      block: 'Bloc fonctionnel',
      istFte: 'ETP actuels',
      keep: 'Maintien chez Bank SE',
      transfer: 'Transfert § 613a',
      cut: 'Réduction nette',
      build: 'Création',
      rationale: 'Justification',
    },
    total: 'Total',
    tsaColumn: 'ETP TSA',
    noticeTitle: 'Remarque sur le bilan',
    unbalanced: (names: string) => `Non équilibré\u00A0: ${names}.`,
    alertTitle:
      'Vérifier la modification d’exploitation (Betriebsänderung) / le plan social (§§ 111, 112 BetrVG, § 95 critères de sélection)',
    alertDetail: (istFte: string, keepFte: string, cutFte: string, transferFte: string) =>
      `Aux ${istFte} ETP actuels ne correspondent que ${keepFte} ETP maintenus chez Bank SE ` +
      `(${cutFte} réduction, ${transferFte} transfert § 613a). ` +
      'Une procédure de candidature imposée ne remplace pas la sélection sociale (§ 1 al. 3 KSchG).',
    alertTsa: (fte: string) =>
      ` Sur les ETP maintenus, ${fte} ETP ne sont mobilisés que temporairement pour le TSA\u00A0; à son terme, le besoin disparaît (capacité résiduelle, «\u00A0stranded capacity\u00A0»).`,
    alertUnassigned: (fte: string) => ` Non encore affectés à une cible\u00A0: ${fte} ETP.`,
    alertOverAssigned: (fte: string) => ` Plus d’ETP affectés qu’il n’en existe dans la situation actuelle\u00A0: ${fte} ETP.`,
    alertHeads: (parts: string) =>
      ` En raison du temps partiel, davantage de personnes que d’ETP sont concernées\u00A0: ${parts}. ` +
      'Le droit du travail compte les têtes, pas les ETP (§ 111 BetrVG, § 17 KSchG).',
    headsCut: (persons: string, fte: string) => `${persons} en réduction (${fte} ETP)`,
    headsTransfer: (persons: string, fte: string) => `${persons} en transfert (${fte} ETP)`,
    headsJoin: ' et ',
  },

  obs: {
    title: 'Point d’attention juridique particulier',
    heading: (conflicts: number) =>
      `Point d’attention juridique particulier\u00A0: ${conflicts} conflit${conflicts === 1 ? '' : 's'} avec l’accord de groupe (OBS)`,
    text:
      'Conflit avec l’accord de groupe (Regelungsabrede\u00A0; interdiction de matrice et d’instruction) entre Bank SE et la société ' +
      'de services (OBS, Sarrebruck). L’instance doit exiger la séparation des sociétés et le respect de l’interdiction de matrice ' +
      'conformément au point 1 de l’accord.',
  },
}
