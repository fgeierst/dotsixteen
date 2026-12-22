import { launch, openPage } from '../lib/browser.mjs'
import { serve } from '../lib/serve.mjs'
const srv = await serve('dist'), browser = await launch(), f = (n) => n.toFixed(1)
console.log('| codec | download KB (gz) | load ms | link, 2 KB pen | link, 20 KB pen | encode ms 2 / 20 KB | decode ms 2 / 20 KB |\n|:--|--:|--:|--:|--:|--:|--:|')
const names = await (async () => { const p = await openPage(browser, { network: null }); await p.page.goto(srv.url); const n = await p.page.evaluate(() => window.names); await p.context.close(); return n })()
for (const name of names) {
  const p = await openPage(browser)
  await p.page.goto(srv.url); await p.page.waitForFunction(() => window.runCodec); await p.page.waitForTimeout(300)
  const before = p.bytes()
  const r = await p.page.evaluate((n) => window.runCodec(n, [2000, 20000], 25), name)
  const [a, b] = [r.sizes[2000], r.sizes[20000]]
  console.log(`| ${name} | ${f((p.bytes() - before) / 1024)} | ${f(r.load)} | ${a.link} | ${b.link} | ${f(a.enc)} / ${f(b.enc)} | ${f(a.dec)} / ${f(b.dec)} |`)
  await p.context.close()
}

console.log('\n| save + loop guard | main thread blocked, inline | blocked, in worker | total, inline | total, in worker |\n|:--|--:|--:|--:|--:|')
const w = await openPage(browser, { network: null })
await w.page.goto(srv.url + '/worker.html')
for (const size of [2000, 20_000, 100_000]) {
  const [inline, off] = await w.page.evaluate((s) => window.compare(s), size)
  console.log(`| ${size / 1000} KB of JS | ${f(inline[0])} ms | ${f(off[0])} ms | ${f(inline[1])} ms | ${f(off[1])} ms |`)
}
await browser.close(); srv.close()
