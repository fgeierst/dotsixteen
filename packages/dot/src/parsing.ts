// How to tell whether code parses on a page that forbids `new Function`: the worker does it, with acorn.
import { run } from './background'
import { parses } from './module'
import type { Parsing } from './runner'

export const parseInWorker: Parsing = {
  isGood: (js) => run('parses', js).catch(() => true),
  // Without an answer, a module is the better guess: most scripts run as one, but no module as a script.
  isModule: async (js) => /\b(import|export|await)\b/.test(js) && !(await run('parsesScript', js).catch(() => false)),
}
/** What this page needs, if it is not the usual. */
export const parsing = () => (parses('') ? undefined : parseInWorker)
