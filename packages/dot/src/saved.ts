// Between the two forms of the steps: as app-history.ts saves them in the browser, and packed. For the worker.
import { FIELDS, type Dot } from './dot'
import { checksum, newest, parse } from './editor/app-history'
import { decodeSteps, encodeSteps } from './steps'

/** Without those that were undone. Nothing, if there are none. Throws if they do not lead to this dot. */
export function packSaved({ saved, dot }: { saved: string; dot: Dot }): string | undefined {
  const { title, files, ...texts } = dot
  const done = parse(JSON.parse(saved)[1])
  return done.length ? encodeSteps({ done, undone: [], texts }) : undefined
}

export function unpackSaved({ steps, dot }: { steps: string; dot: Dot }): string {
  const { title, files, ...texts } = dot
  return JSON.stringify([checksum(FIELDS.map((f) => dot[f])), newest(decodeSteps({ steps, texts }).done), []])
}
