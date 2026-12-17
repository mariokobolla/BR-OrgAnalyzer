import type { SlideTexts } from './de.ts'

/**
 * Englische Folientexte (britische Schreibweise, Dokumentsprache en-GB). Gesetzesverweise bleiben deutsch („§ 99 BetrVG“), wo
 * es ein Fachbegriff des deutschen Rechts ist, steht der deutsche Begriff in Klammern („Regelungsabrede“, „Betriebsänderung“).
 */
export const en: SlideTexts = {
  document: {
    title: (subject: string) => `${subject} – Org chart`,
    subject: 'Org chart current/target',
    untitled: 'Reorganisation',
    asOf: (date: string) => `As of ${date}`,
  },

  objects: {
    title: 'Title',
    project: 'Project',
    path: 'Path',
    rule: 'Divider',
    footer: 'Footer',
    connector: 'Connector',
    legend: 'Legend',
    heading: 'Heading',
    notice: 'Notice',
    table: 'Table',
    position: (id: string) => `Position ${id}`,
    person: (number: number, pool: number) => `Person ${number} Pool ${pool}`,
    pool: (pool: number) => `Pool ${pool}`,
    poolDescription: (pool: number) => `Pool ${pool} description`,
    poolEmpty: (pool: number) => `Pool ${pool} empty`,
  },

  org: {
    ist: 'Current org chart',
    soll: 'Target org chart',
    detail: (name: string) => `${name} – detail`,
    overview: (name: string) => `${name} – overview`,
    root: 'Entire organisation',
    part: (index: number, count: number) => ` · part ${index}/${count}`,
    emptyIstTransition: 'No current state recorded (transitional mandate, § 21a BetrVG): the new employer has no current state yet.',
    emptyIst: 'No positions are recorded in the current state.',
    emptySoll: 'No positions are recorded in the target state.',
    detailLink: (slide: number) => `→ Detail: slide ${slide}`,
    detailTooltip: (slide: number) => `Go to slide ${slide}`,
  },

  legend: {
    title: 'Legend:',
    kinds: {
      obs: 'OBS conflict (Regelungsabrede)',
      notBr: 'Position outside works council jurisdiction',
      vacant: 'Vacant position',
      outside: 'Change outside works council jurisdiction',
      NEUE_STELLE_93: 'Vacancy / new position (§ 93 BetrVG)',
      ZUGANG_99: 'New hire / arrival (§ 99 BetrVG)',
      VERSETZUNG_99: 'Transfer (§ 99 BetrVG)',
      HOEHERGRUPPIERUNG: 'Higher grading (§ 99 BetrVG)',
      RUECKGRUPPIERUNG: 'Lower grading (§ 99 BetrVG)',
      EINGRUPPIERUNG: 'Grading / regrading (§ 99 BetrVG)',
      FREMDPERSONAL_92: 'External staff (§ 92 BetrVG)',
      WEGFALL: 'Previous assignment ends',
      STELLENAENDERUNG: 'Position changed',
      FUEHRUNGSSPANNE: 'Critical span of control',
    },
  },

  tile: {
    vacant: 'Vacant',
    shared: 'Shared position',
    free: (share: string) => `${share} free`,
    occupiedFree: (occupied: string, free: string) => `${occupied} filled · ${free} free`,
    fteUnit: 'FTE',
    executive: 'EXEC',
  },

  badge: {
    obs: 'OBS conflict',
    transfer: 'Transfer § 99',
    higher: (from: string, to: string) => `Higher grading ${from}→${to}`,
    lower: (from: string, to: string) => `Lower grading ${from}→${to}`,
    regrade: (from: string, to: string) => `Regrading ${from}→${to}`,
    noGrade: 'none',
    vacancyNew: 'New position § 93',
    vacancyFreed: 'Position vacated § 93',
    vacancyChanged: 'Vacancy changed § 93',
    partVacancy: 'Part-vacancy § 93',
    partVacancyShare: (share: string) => `Part-vacancy ${share} § 93`,
    arrival: 'New hire § 99',
    executive: 'Notification § 105',
    span: (directReports: number) => `Span of control ${directReports}`,
    removed: 'Assignment ends',
    external: 'External staff § 92',
    changed: 'Position changed',
    pool: 'Employee pool',
    outside: (labels: string) => `outside BR: ${labels}`,
  },

  pool: {
    title: 'Employee pool in the target state',
    counts: (pool1: number, pool2: number) => `Pool 1: ${pool1} · Pool 2: ${pool2} persons`,
    page: (page: number, pages: number) => ` · page ${page}/${pages}`,
    title1: 'Pool 1: No position / retention unresolved (former employer)',
    title2: 'Pool 2: Transfer to the new employer (§ 613a BGB)',
    description1:
      'Counts in full towards staff reduction (§ 111 BetrVG) and continued employment (§ 102 para. 3 no. 3 BetrVG). ' +
      'Also persons who objected to the transfer (§ 613a para. 6 BGB).',
    description2:
      'No staff reduction: the transfer is planned for documentation purposes for the reconciliation of interests ' +
      '(Interessenausgleich). An objection (§ 613a para. 6 BGB) moves the person to Pool 1.',
    none: 'No persons',
    objection: 'Objection § 613a para. 6',
    consent: {
      pending: 'Open – objection still possible',
      no_objection: 'No objection (period expired)',
      consented: 'Waiver of objection declared',
    },
    deadline: (date: string) => `Objection possible until ${date}`,
    former: (former: string) => `formerly ${former}`,
    noTitle: 'no title',
    targetPosition: (id: string) => `Target position ${id}`,
    retentionOpen: 'Retention unresolved',
  },

  meta: {
    division: (value: string) => `Business area: ${value}`,
    meeting: (date: string) => `Meeting: ${date}`,
    agendaPrefix: 'Agenda item',
    agendaStart: /^(?:top|item|agenda)\b/i,
    transitionMandate: 'Transitional mandate (§ 21a BetrVG, up to 6 months)',
  },

  summary: {
    title: 'Management Summary',
    continued: 'Management Summary (continued)',
    columnCheck: 'Check item',
    columnResult: 'Result',
    none: 'none',
    seeSection: (section: number) => `see resolution template, section ${section}`,
    labels: {
      scope: 'Scope',
      jurisdiction: 'Works council jurisdiction',
      consent: 'Measures requiring consent (§ 99 BetrVG)',
      vacancies: 'New or changed vacancies (check internal posting, § 93 BetrVG)',
      spans: (max: number) => `Critical spans of control (more than ${max} direct reports)`,
      hints: 'Further review items (removals, changed positions, external staff)',
      executive: 'Executive employees – notification under § 105 BetrVG',
      pool: 'Employee pool (without position / retention unresolved)',
      staffReduction: 'Staff reduction: retention enquiries (guideline value § 111 BetrVG)',
      tom: 'TOM and FTE balance (macro overview)',
      governance: 'Internal bank governance check (competence rules, non-blocking)',
      obs: 'Group agreement conflict (Regelungsabrede, OBS Saarbrücken)',
      outside: 'Changes outside works council jurisdiction (for information only)',
    },
    count: {
      position: (n: number) => `${n} ${n === 1 ? 'position' : 'positions'}`,
      case: (n: number) => `${n} ${n === 1 ? 'case' : 'cases'}`,
      transfer: (n: number) => `${n} ${n === 1 ? 'transfer' : 'transfers'}`,
      higher: (n: number) => `${n} ${n === 1 ? 'higher grading' : 'higher gradings'}`,
      lower: (n: number) => `${n} ${n === 1 ? 'lower grading' : 'lower gradings'}`,
      regrade: (n: number) => `${n} ${n === 1 ? 'other (re)classification' : 'other (re)classifications'}`,
      arrival: (n: number) => `${n} ${n === 1 ? 'hiring/arrival' : 'hirings/arrivals'}`,
      person: (n: number) => `${n} ${n === 1 ? 'person' : 'persons'}`,
      vacancy: (n: number) => `${n} ${n === 1 ? 'unfilled vacancy' : 'unfilled vacancies'}`,
      partVacancy: (n: number) => `${n} ${n === 1 ? 'part-vacancy' : 'part-vacancies'}`,
      inquiry: (n: number) => `${n} ${n === 1 ? 'retention enquiry' : 'retention enquiries'}`,
      note: (n: number) => `${n} ${n === 1 ? 'note' : 'notes'}`,
      warning: (n: number) => `${n} ${n === 1 ? 'warning' : 'warnings'}`,
      head: (n: number) => `${n} ${n === 1 ? 'head' : 'heads'}`,
      measure: (n: number) => `${n} ${n === 1 ? 'measure' : 'measures'}`,
    },
    scope: (positions: string, positionsBefore: number) => `${positions} in the target state (current: ${positionsBefore})`,
    jurisdiction: (positions: string, locations: string) => `${positions} at the locations ${locations}`,
    consent: (cases: string, parts: string) => `${cases} (${parts})`,
    executive: (measures: string, seeSection: string) => `${measures} – ${seeSection}`,
    poolTransfers: (persons: string) => `${persons} with planned transfer under § 613a BGB`,
    poolObjections: (persons: string) => `${persons} with objection under § 613a para. 6 BGB`,
    poolDetail: (parts: string) => ` (of which ${parts})`,
    poolText: (persons: string, detail: string, seeSection: string) =>
      `${persons} without a position, retention unresolved${detail} – ${seeSection}`,
    poolOpenJoin: ' and ',
    poolContinued: (text: string, open: string) => `${text}; check continued employment: ${open} in the target state`,
    staffReduction: (inquiries: string, threshold: number, status: string) => `${inquiries} of ${threshold} – ${status}`,
    staffReductionReached: 'Guideline value reached: check operational change (§§ 111 et seq. BetrVG)',
    staffReductionBelow: 'Guideline value not reached',
    governance: (notes: string, warnings: string, seeSection: string) => `${notes}${warnings} – ${seeSection}`,
    governanceWarnings: (warnings: string) => ` (of which ${warnings})`,
    tomKeep: (fte: string) => `Remaining at Bank SE ${fte}`,
    tomTsa: (fte: string) => `TSA FTE ${fte}`,
    tomTransfer: (fte: string) => `Transfer § 613a ${fte}`,
    tomCut: (fte: string) => `Reduction ${fte}`,
    tomBuild: (fte: string) => `Build-up ${fte}`,
    tomHeads: (heads: string) => ` (${heads})`,
    tom: (istFte: string, heads: string, parts: string, seeSection: string) => `Current ${istFte} FTE${heads} → ${parts} – ${seeSection}`,
    obsConflicts: (n: number) => `${n} – see special review notice`,
  },

  tom: {
    title: 'TOM and FTE balance',
    subtitle: 'Macro overview of the functional blocks in FTE (§§ 111, 112 BetrVG, § 613a BGB)',
    continued: ' · continued',
    columns: {
      block: 'Functional block',
      istFte: 'Current FTE',
      keep: 'Remaining at Bank SE',
      transfer: 'Transfer § 613a',
      cut: 'Net reduction',
      build: 'Build-up',
      rationale: 'Rationale',
    },
    total: 'Total',
    tsaColumn: 'TSA FTE',
    noticeTitle: 'Note on the balance',
    unbalanced: (names: string) => `Not balanced: ${names}.`,
    alertTitle: 'Operational change (Betriebsänderung) / social plan to be reviewed (§§ 111, 112 BetrVG, § 95 selection guidelines)',
    alertDetail: (istFte: string, keepFte: string, cutFte: string, transferFte: string) =>
      `The ${istFte} current FTE are matched by only ${keepFte} remaining FTE at Bank SE ` +
      `(${cutFte} reduction, ${transferFte} transfer § 613a). ` +
      'A forced application procedure does not replace social selection (§ 1 para. 3 KSchG).',
    alertTsa: (fte: string) =>
      ` Of the remaining FTE, ${fte} FTE are tied up only temporarily for the TSA; once it has ended, the demand ceases (stranded capacity).`,
    alertUnassigned: (fte: string) => ` Not yet assigned to a target: ${fte} FTE.`,
    alertOverAssigned: (fte: string) => ` More assigned than available in the current state: ${fte} FTE.`,
    alertHeads: (parts: string) =>
      ` Because of part-time work, more heads than FTE are affected: ${parts}. ` +
      'Labour law counts heads, not FTE (§ 111 BetrVG, § 17 KSchG).',
    headsCut: (persons: string, fte: string) => `${persons} in reduction (${fte} FTE)`,
    headsTransfer: (persons: string, fte: string) => `${persons} in transfer (${fte} FTE)`,
    headsJoin: ' and ',
  },

  obs: {
    title: 'Special legal review notice',
    heading: (conflicts: number) =>
      `Special legal review notice: ${conflicts} conflict${conflicts === 1 ? '' : 's'} with the group agreement (OBS)`,
    text:
      'Conflict with the group agreement (Regelungsabrede; matrix and instruction ban) between Bank SE and the service company ' +
      '(OBS, Saarbrücken). The works council must demand the separation of the companies and compliance with the matrix ban ' +
      'under no. 1 of the agreement.',
  },
}
