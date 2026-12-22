// Work that must not compete with typing. Loaded after startup, so its size does not delay the first paint.
import { encodePen } from './codec'
import { guardLoops } from './loops'

const jobs = { encodePen, guardLoops }
export type Jobs = typeof jobs

addEventListener('message', async ({ data: { id, job, input } }) => {
  postMessage({ id, result: await jobs[job as keyof Jobs](input as never) })
})
