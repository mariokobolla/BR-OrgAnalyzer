import * as app from './app.ts'
import * as balanceText from './balanceText.ts'
import * as cockpit from './cockpit.ts'
import * as common from './common.ts'
import * as edit from './edit.ts'
import * as explorer from './explorer.ts'
import * as findings from './findings.ts'
import * as governance from './governance.ts'
import * as hearing from './hearing.ts'
import * as help from './help.ts'
import * as mandateText from './mandateText.ts'
import * as perimeterText from './perimeterText.ts'
import * as personText from './personText.ts'
import * as pool from './pool.ts'
import * as quickInput from './quickInput.ts'
import * as scenarioText from './scenarioText.ts'
import * as scenarioUi from './scenarioUi.ts'
import * as summary from './summary.ts'
import * as tom from './tom.ts'
import * as tomText from './tomText.ts'
import * as transfer from './transfer.ts'
import * as tree from './tree.ts'

/**
 * Alle Wörterbuch-Bereiche. `de.ts`, `en.ts` und `fr.ts` setzen sie unter ihrem Namen in das Wörterbuch der Oberfläche ein
 * (`app` zusammen mit den Texten der Kopfzeile aus Phase 1); die Tests lesen ihre Ausnahmen (`exemptions`).
 */
export const AREAS = {
  app,
  balanceText,
  cockpit,
  common,
  edit,
  explorer,
  findings,
  governance,
  hearing,
  help,
  mandateText,
  perimeterText,
  personText,
  pool,
  quickInput,
  scenarioText,
  scenarioUi,
  summary,
  tom,
  tomText,
  transfer,
  tree,
} as const

export type AreaName = keyof typeof AREAS
