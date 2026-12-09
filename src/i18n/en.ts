import type { Messages } from './de.ts'
import { AREAS } from './areas/index.ts'

/** Englisches Wörterbuch der Oberfläche (britische Schreibweise, passend zur Dokumentsprache en-GB der Folien). */
export const en: Messages = {
  app: {
    pageTitle: 'BR-OrgBoard – Reorganisation analysis',
    subtitle: 'Reorganisation analysis for the works council · runs locally in the browser',
    ...AREAS.app.en,
  },

  language: {
    groupLabel: 'Interface language',
    groupTitle:
      'Interface language and default for the PowerPoint slides. Resolution templates for the works council are always in German.',
  },

  document: {
    germanOnlyNote: 'Always generated in German.',
    germanOnlyBanner:
      'Official works council (BR) resolution templates are always generated in German (the language of the works council proceedings under the BetrVG), regardless of the interface language.',
  },

  tabs: {
    groupLabel: 'View',
    org: 'Org chart (current / target)',
    tom: 'TOM designer (FTE planning)',
    cockpit: 'Restructuring cockpit',
    capabilitiesSuffix: ' functional blocks',
  },

  menu: {
    file: {
      label: 'File / Project',
      title: 'Open, save, partial XML for large organisations and transition export for the new employer',
      openMarkdown: {
        label: 'Open template (.md)',
        title: 'Opens a resolution template saved with “Save Markdown (.md)”, including its data',
      },
      openXml: {
        label: 'Open XML (.xml)',
        title: 'Opens a data set saved with “Save XML”, including the TOM',
      },
      saveMarkdown: {
        label: 'Save Markdown (.md)',
        title: 'Saves the resolution template together with the complete data set (current, target, pool, TOM); “Open template” loads it again',
      },
      saveXml: {
        label: 'Save XML (.xml)',
        title: 'Saves the complete data set (current, target, pool and TOM) locally as an XML file. “Open XML” loads it again.',
      },
      saveXmlFocus: {
        label: 'Save XML: focus excerpt (.xml)',
        title:
          'Saves the focus excerpt (sub-tree with related functional blocks and pool persons) as partial XML. ' +
          'This is not a backup of the complete data set; with the complete state selected above the trees, this entry saves everything.',
      },
      focusXml: {
        label: 'Partial XML: save focus sub-tree',
        title: 'Saves the focused sub-tree with related functional blocks and pool persons as partial XML',
        titleNeedsFocus: 'First focus on a sub-tree using a tile’s action menu',
      },
      splitXml: { label: 'Partial XML: split by divisions/departments …' },
      mergeXml: { label: 'Partial XML: merge …' },
      carveOut: {
        label: 'Transition export: removed / transferred positions (new employer) …',
        title:
          'Creates a separate data set for the new employer (§ 613a BGB, transitional mandate § 21a BetrVG): ' +
          'empty current state, transferred positions in the target state with staffing proposals',
      },
    },
    export: {
      label: 'Export / Share',
      title: 'Share the resolution template as a Word file, the org chart as PowerPoint, via Outlook or as CSV for Human Resources (Excel)',
      word: { label: 'Word resolution template (.docx)', title: 'Download the resolution template as a Word file' },
      outlook: { label: 'Outlook draft (.eml)' },
      copyMail: { label: 'Copy as e-mail (Ctrl+V)' },
      pptxBoth: {
        label: 'PowerPoint: current & target (.pptx)',
        title:
          'Management Summary, current and target org charts (top-down, 16:9) with BetrVG colour coding and the employee pool as an ' +
          'editable PowerPoint file; with a TOM also the TOM balance',
      },
      pptxSoll: {
        label: 'PowerPoint: target org chart only (.pptx)',
        title: 'Only the target org chart with BetrVG colour coding and the employee pool',
      },
      pptxIst: { label: 'PowerPoint: current org chart only (.pptx)', title: 'Only the current org chart' },
      pptxLanguagesHint: 'You choose the slide languages (German, English, French) in the next step.',
      design: {
        label: 'Load PowerPoint design from template …',
        labelActive: 'PowerPoint design: active (change …)',
        title:
          'Reads a local PowerPoint template (.potx, .pptx) in the browser and applies its font, colours and safe area to the ' +
          'PowerPoint exports; the template’s logo, master and texts are left out',
        titleActive: 'The PowerPoint exports use the design of a locally read template: change it or return to the default design',
      },
      csvData: {
        label: 'CSV: all data for HR (.csv)',
        title: 'Data for Human Resources: UTF-8 with BOM, semicolon and decimal comma – opens directly in Excel with German regional settings',
      },
      csvTom: { label: 'CSV: TOM balance (.csv)', titleUnavailable: 'The TOM has no functional blocks yet' },
    },
    print: { label: 'Print preview / PDF', title: 'View, print or save the resolution template as PDF' },
    help: { label: 'Help: quick guide and colour legend', title: 'Help: quick guide, colour legend and keyboard shortcuts' },
  },

  pptxExport: {
    title: 'PowerPoint export',
    intro: 'The org chart is created as an editable PowerPoint file (16:9). A separate file is created for each language you choose.',
    scopeLegend: 'Content',
    scope: {
      both: 'Current & target (with Management Summary)',
      soll: 'Target org chart only',
      ist: 'Current org chart only',
    },
    languagesLegend: 'Slide languages',
    languagesHint:
      'Headings, labels, legends and review items are translated. Names, position titles and your own texts stay unchanged; ' +
      'references to legislation stay German (e.g. “§ 99 BetrVG”).',
    atLeastOne: 'Please choose at least one language.',
    fileNames: (names: string) => `File names: ${names}`,
    multipleDownloads: (count: number) =>
      `The browser downloads ${count} files one after another and may ask whether it may save several files.`,
    designActive: 'The PowerPoint design of the selected template applies to all files.',
    cancel: 'Cancel',
    create: (count: number) => (count === 1 ? 'Create file' : `Create ${count} files`),
    success: (fileNames: readonly string[], withDesign: boolean) => {
      const design = withDesign ? ' in the design of the selected template' : ''
      return fileNames.length === 1
        ? `PowerPoint file “${fileNames[0]}” created (browser download folder)${design}.`
        : `${fileNames.length} PowerPoint files created in the browser download folder: ${fileNames.join(', ')}${design}.`
    },
    error: 'The PowerPoint file could not be created. Please save the current state as Markdown (.md) and reload the page.',
    errorPartial: (done: number, total: number) =>
      `${done} of ${total} PowerPoint files were created, then an error occurred. Please save the current state as Markdown (.md) and reload the page.`,
  },

  locations: {
    FRA: 'Frankfurt am Main',
    DUS: 'Düsseldorf',
    HAM: 'Hamburg',
    ESS: 'Essen',
    HAN: 'Hanover',
    MUE: 'Münster',
    BRE: 'Bremen',
    ROT: 'Rottweil',
    SBR: 'Saarbrücken',
    PAR: 'Paris',
    TUN: 'Tunis',
    EXT: 'External',
  },

  structureRoles: {
    vorstand: 'Management Board',
    bereichsleitung: 'Division Head',
    abteilungsleitung: 'Department Head',
    gruppenleitung: 'Group Head',
    teamleitung: 'Team / Section Lead',
    fachstruktur: 'Specialist track',
  },

  balanceText: AREAS.balanceText.en,
  cockpit: AREAS.cockpit.en,
  common: AREAS.common.en,
  edit: AREAS.edit.en,
  explorer: AREAS.explorer.en,
  findings: AREAS.findings.en,
  governance: AREAS.governance.en,
  hearing: AREAS.hearing.en,
  help: AREAS.help.en,
  mandateText: AREAS.mandateText.en,
  perimeterText: AREAS.perimeterText.en,
  personText: AREAS.personText.en,
  pool: AREAS.pool.en,
  quickInput: AREAS.quickInput.en,
  scenarioText: AREAS.scenarioText.en,
  scenarioUi: AREAS.scenarioUi.en,
  summary: AREAS.summary.en,
  tom: AREAS.tom.en,
  tomText: AREAS.tomText.en,
  transfer: AREAS.transfer.en,
  tree: AREAS.tree.en,
}
