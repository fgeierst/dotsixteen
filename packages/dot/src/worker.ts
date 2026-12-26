// Work that must not compete with typing. Loaded after startup, so its size does not delay the first paint.
import { parse } from 'acorn'
import { encodeDot } from './codec'
import { guardLoops, parsesModule, parsesScript } from './loops'
import { packSaved, unpackSaved } from './saved'
import { decodeSteps, encodeSteps } from './steps'

// 35 kB, so not before the JS editor is used.
let types: Promise<ReturnType<typeof import('./types').createTypes>> | undefined
const loadTypes = () => (types ??= import('./types').then((m) => m.createTypes(parse)).catch((error) => {
  types = undefined // Offline, perhaps. The next word tries again.
  throw error
}))
/** The members of what stands before the dot at `offset`. None if its type is not known. */
const membersAt = async ({ js, offset, html }: { js: string; offset: number; html: string }) => (await (await loadTypes()).names(js, offset, { html })).sort()

// 24 kB, so not before something is formatted.
let formatter: Promise<typeof import('./format')> | undefined
const format = async (code: Partial<Record<'html' | 'css' | 'js', string>>) =>
  (await (formatter ??= import('./format').catch((error) => {
    formatter = undefined
    throw error
  }))).format(code)

/** As one or the other. */
const parses = (code: string) => parsesScript(code) || parsesModule(code)

const jobs = { encodeDot, encodeSteps, decodeSteps, packSaved, unpackSaved, guardLoops, parses, parsesModule, parsesScript, membersAt, format }
export type Jobs = typeof jobs

addEventListener('message', async ({ data: { id, job, input } }) => {
  // An error in here would not reach `onerror`, and the caller would wait forever.
  try {
    postMessage({ id, result: await jobs[job as keyof Jobs](input as never) })
  } catch (error) {
    postMessage({ id, error: String(error) }) // As text: not every error can be copied.
  }
})
