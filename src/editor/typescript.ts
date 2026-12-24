// Suggestions with real types, from TypeScript 7: the compiler as WebAssembly, in a worker of its own.
// 14 MB, so nothing of it loads before someone turns it on, and then only for the JS editor.
import { compiler } from 'virtual:typescript'

const KEY = 'typescript'
/** A compiler that keeps failing is not started again and again. */
const MAX_FAILURES = 3

let worker: Worker | undefined
let lastId = 0
let failures = 0
const waiting = new Map<number, PromiseWithResolvers<string[]>>()

function stop(error: unknown) {
  worker?.terminate()
  worker = undefined
  waiting.forEach((asked) => asked.reject(error))
  waiting.clear()
}

function start() {
  worker = new Worker(new URL('./typescript-worker.ts', import.meta.url), { type: 'module', name: compiler })
  worker.onmessage = ({ data: { id, names, error } }) => {
    if (error) return fail(error)
    waiting.get(id)?.resolve(names)
    waiting.delete(id)
  }
  worker.onerror = () => fail('The worker failed')
}

/** After an error the compiler cannot go on. The next question starts a new one. */
function fail(error: string) {
  failures++
  stop(new Error(error))
}

/** The names that fit at `offset`, best first. Rejects if the compiler fails. */
export function namesAt(text: string, offset: number): Promise<string[]> {
  if (failures >= MAX_FAILURES) return Promise.reject(new Error('TypeScript failed too often'))
  if (!worker) start()
  const asked = Promise.withResolvers<string[]>()
  waiting.set(++lastId, asked)
  worker!.postMessage({ id: lastId, text, offset })
  return asked.promise
}

/** Loads it, and has it read the types of the browser, which is most of the first answer. */
export const warmUp = () => namesAt('document.', 9)

/** Resolves when TypeScript can answer. Only then is the choice remembered. */
export async function turnOn() {
  failures = 0
  await warmUp()
  localStorage.setItem(KEY, 'on')
}

export function turnOff() {
  localStorage.removeItem(KEY)
  stop(new Error('Turned off'))
}
