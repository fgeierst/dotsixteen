// npm run bench [-- startup | -- typing <bytes>] — runs sequentially on purpose: parallel pages would skew each other
import { launch, openPage, typeAndMeasure } from '../lib/browser.mjs'
import { serve } from '../lib/serve.mjs'
import { median, quantile } from '../lib/stats.mjs'

const only = process.argv[2]
const N = 6, TYPING_RUNS = 2
const EDITORS = (process.env.EDITORS?.split(',') ?? ['textarea', 'own', 'microlighter', 'codejar', 'prism-code-editor', 'codemirror', 'ace', 'monaco'])
const SIZES = process.argv[3] ? [+process.argv[3]] : [1_000, 10_000, 100_000]
const srv = await serve('dist')
const browser = await launch()
const rows = Object.fromEntries(EDITORS.map((e) => [e, { kb: 0, ready: [], cost: {}, p95: {} }]))

// Interleaved, so machine drift hits every candidate equally.
if (only !== 'typing') for (let i = 0; i < N; i++) for (const ed of EDITORS) {
  const p = await openPage(browser)
  await p.page.goto(`${srv.url}/${ed}.html`)
  await p.page.waitForFunction(() => window.readyAt)
  rows[ed].ready.push(await p.page.evaluate(() => window.readyAt))
  if (i === 0) {
    await p.page.waitForTimeout(300)
    rows[ed].kb = p.bytes() / 1024
  }
  if (p.errors.length) throw new Error(`${ed}: ${p.errors}`)
  await p.context.close()
}
if (only !== 'startup') for (const bytes of SIZES) for (let i = 0; i < TYPING_RUNS; i++) for (const ed of EDITORS) {
  const p = await openPage(browser, { network: null })
  await p.page.goto(`${srv.url}/${ed}.html?bytes=${bytes}`)
  await p.page.waitForFunction(() => window.readyAt)
  await p.page.waitForTimeout(400)
  await p.page.evaluate(() => window.focusMiddle())
  await p.page.waitForTimeout(100)
  const text = 'const a = x1;'
  const r = await typeAndMeasure(p.page, p.cdp, text, 40)
  if (!(await p.page.evaluate((t) => window.value().includes(t), text))) throw new Error(`${ed}@${bytes}: typed text did not arrive`)
  ;(rows[ed].cost[bytes] ??= []).push(r.cost)
  ;(rows[ed].p95[bytes] ??= []).push(quantile(r.latency, 0.95))
  await p.context.close()
}
await browser.close(); srv.close()

const f = (n) => (n === undefined ? '-' : n.toFixed(n < 10 ? 1 : 0))
const med = (xs) => (xs?.length ? median(xs) : undefined)
console.log(`| editor | transfer KB (gz) | ready ms | ${SIZES.map((s) => `ms/key @${s / 1000}KB`).join(' | ')} | p95 latency @${SIZES.at(-1) / 1000}KB |`)
console.log(`|:--|--:|--:|${SIZES.map(() => '--:').join('|')}|--:|`)
for (const [e, r] of Object.entries(rows)) console.log(`| ${e} | ${f(r.kb)} | ${f(med(r.ready))} | ${SIZES.map((s) => f(med(r.cost[s]))).join(' | ')} | ${f(med(r.p95[SIZES.at(-1)]))} |`)
