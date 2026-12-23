// Work that must not compete with typing. Loaded after startup, so its size does not delay the first paint.
import { encodeDot } from './codec'
import { guardLoops } from './loops'

const jobs = { encodeDot, guardLoops }
export type Jobs = typeof jobs

addEventListener('message', async ({ data: { id, job, input } }) => {
  // An error in here would not reach `onerror`, and the caller would wait forever.
  try {
    postMessage({ id, result: await jobs[job as keyof Jobs](input as never) })
  } catch (error) {
    postMessage({ id, error: String(error) }) // As text: not every error can be copied.
  }
})
