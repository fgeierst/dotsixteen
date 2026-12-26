// How small are the steps of a dot, and how long does it take to unpack them?   node bench/steps/run.mjs [--holdout]
import { brotliCompressSync, deflateRawSync } from 'node:zlib'
import { bundle } from '../../test/fuzz.mjs'
import { launch, openPage } from '../lib/browser.mjs'
import { median } from '../lib/stats.mjs'
import { sessions } from './sessions.mjs'

const link = (bytes) => Math.ceil((bytes.length * 4) / 3)
/** Newest first, without the text that a step has added: what git's deltas would keep. */
const deltas = ({ done, undone }) => JSON.stringify([
  done.toReversed().map((e) => [e.field, e.at, e.ins.length, e.del, ...(e.joined ? [1] : [])]),
  undone.map((e) => [e.field, e.at, e.del.length, e.ins, ...(e.joined ? [1] : [])]),
])

const all = await sessions(process.argv.includes('--holdout') ? 'holdout' : 'dev')
// One that is as long as they get: all of them in one dot, one after the other.
const long = { name: 'all of them', done: [], undone: [], texts: { html: '', css: '', js: '', md: '' } }
for (const { done, texts } of all) {
  long.done.push(...done.map((e) => ({ ...e, at: e.at + long.texts[e.field].length })))
  for (const field in texts) long.texts[field] += texts[field]
}
long.done = long.done.slice(-10_000)
long.saved = JSON.stringify([0, long.done.map((e) => [e.field, e.at, e.del, e.ins]), []])

const browser = await launch()
const { page } = await openPage(browser, { network: null })
await page.addScriptTag({ content: (await bundle('Steps', `export * from '/packages/dot/src/steps.ts'`)).js })
const rows = []
for (const { name, saved, ...steps } of [...all, long]) {
  const { text, pack, unpack } = await page.evaluate((steps) => {
    const text = Steps.encodeSteps(steps)
    const time = (work) => Array.from({ length: 5 }, () => {
      const start = performance.now()
      work()
      return performance.now() - start
    })
    return { text, pack: time(() => Steps.encodeSteps(steps)), unpack: time(() => Steps.decodeSteps({ steps: text, texts: steps.texts })) }
  }, steps)
  rows.push({
    name,
    steps: steps.done.length + steps.undone.length,
    code: Object.values(steps.texts).join('').length,
    'code, in the link': link(deflateRawSync(JSON.stringify(Object.values(steps.texts)))),
    'as saved': saved.length,
    deflate: link(deflateRawSync(saved)),
    'brotli 11': link(brotliCompressSync(saved)),
    'deltas, deflate': link(deflateRawSync(deltas(steps))),
    ours: text.length,
    'pack ms': Math.round(median(pack)),
    'unpack ms': Math.round(median(unpack)),
  })
}
await browser.close()
const sum = { name: 'sum of the sessions' }
for (const key of Object.keys(rows[0]).slice(1)) sum[key] = rows.slice(0, -1).reduce((n, row) => n + row[key], 0)
console.log('Sizes in characters of a link, except as saved. Times with the CPU 4x slower.')
console.table([...rows.slice(0, -1), sum, rows.at(-1)])
