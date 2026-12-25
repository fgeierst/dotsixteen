import type { Jobs } from './worker'

let start = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
/** For pages on another origin than this code: a browser does not start workers from there. */
export const startWorkerWith = (other: () => Worker) => (start = other)

let worker: Worker | undefined
let lastId = 0
const waiting = new Map<number, PromiseWithResolvers<never>>()

/** Called once the page is idle, so the first edit does not pay for it. */
export function warmUp() {
  if (worker) return
  worker = start()
  worker.onmessage = ({ data: { id, result, error } }) => {
    waiting.get(id)?.[error ? 'reject' : 'resolve'](error ?? result)
    waiting.delete(id)
  }
  worker.onerror = () => {
    waiting.forEach((job) => job.reject(new Error('Worker failed')))
    waiting.clear()
    worker = undefined
  }
}

/** Runs a job from worker.ts off the main thread. */
export function run<J extends keyof Jobs>(job: J, input: Parameters<Jobs[J]>[0]): Promise<Awaited<ReturnType<Jobs[J]>>> {
  warmUp()
  const pending = Promise.withResolvers<never>()
  waiting.set(++lastId, pending)
  worker!.postMessage({ id: lastId, job, input })
  return pending.promise
}
