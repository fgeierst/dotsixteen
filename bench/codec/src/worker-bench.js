// What the worker saves: main-thread time for one save + loop guard, inline and off-thread.
import { acorn } from './acorn.js'
import { encodePen } from '../../../src/core/codec.ts'
import { guardLoops } from '../../../src/core/loops.ts'
import { run } from '../../../src/core/background.ts'
const median = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1]
/** The longest time the main thread did not answer while `f` ran, and how long `f` took. */
async function measure(f) {
  const c = new MessageChannel(); let last = performance.now(), worst = 0, on = true
  c.port1.onmessage = () => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; if (on) c.port2.postMessage(0) }
  c.port2.postMessage(0)
  await new Promise((r) => setTimeout(r, 20)); worst = 0
  const t = performance.now(); await f(); const total = performance.now() - t
  await new Promise((r) => setTimeout(r, 0)); on = false
  return [worst, total]
}
window.compare = async (size) => {
  // A whole number of top-level statements, so that it parses.
  const js = 'function area(w, h) {\n  for (let i = 0; i < w; i++) h += `${w * i} px`.length\n  return h\n}\n'.repeat(Math.ceil(size / 95))
  const pen = { title: '', html: '', css: '', js }
  const inline = [], off = []
  await run('guardLoops', js)
  for (let i = 0; i < 9; i++) {
    inline.push(await measure(async () => { guardLoops(js); await encodePen(pen) }))
    off.push(await measure(() => Promise.all([run('guardLoops', js), run('encodePen', pen)])))
  }
  return [inline, off].map((x) => [median(x.map((r) => r[0])), median(x.map((r) => r[1]))])
}
