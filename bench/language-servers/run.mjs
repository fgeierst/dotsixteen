// npm run bench, or after that: node run.mjs [size | startup | latency | memory | quality] [builds of the app, for quality]
// One after the other on purpose: parallel pages would skew each other.
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { gzipSync } from 'node:zlib'
import { CPU_SLOWDOWN, launch, NETWORK } from '../lib/browser.mjs'
import { serve as serveApp } from '../lib/serve.mjs'
import { median } from '../lib/stats.mjs'
import { CASES, HTML, sample } from './samples.mjs'
import { serve } from './serve.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const [only, ...builds] = process.argv.slice(2)
const ENGINES = process.env.ENGINES?.split(',') ?? ['css', 'html', 'htmlcss', 'ts6', 'ts7']
const LANGUAGES = { css: ['css'], html: ['html'], htmlcss: ['css', 'html'], ts6: ['js'], ts7: ['js'] }
const srv = await serve('dist')
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const table = (head, rows) => console.log(`\n| ${head.join(' | ')} |\n|:--|${head.slice(1).map(() => '--:').join('|')}|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}`)
const open = async (context) => {
  const page = await context.newPage()
  await page.goto(srv.url)
  await page.waitForFunction(() => window.start)
  return page
}

function size() {
  const rows = [...srv.files].filter(([path]) => /worker|libs|wasm$/.test(path))
  table(['file', 'raw kB', 'gzip kB', 'Brotli kB'], rows.map(([path, { raw, body }]) => [path, ...[raw.length, gzipSync(raw, { level: 9 }).length, body.length].map((n) => (n / 1000).toFixed(1))]))
}

/** From starting the worker to its first suggestion, on a 4G network, but with a fast processor. */
async function startup() {
  const rows = []
  for (const engine of ENGINES) {
    const [cold, cached] = [[], []]
    let sent = 0
    for (let i = 0; i < (engine === 'ts7' ? 3 : 5); i++) {
      // A real profile: in incognito, Chromium does not keep a file this large, nor compiled WebAssembly.
      const context = await chromium.launchPersistentContext('')
      const page = await context.newPage()
      const first = async () => {
        Object.assign(srv.net, { rate: 0, rtt: 0 })
        await page.goto(srv.url)
        await page.waitForFunction(() => window.start)
        Object.assign(srv.net, { rate: NETWORK.downloadThroughput, rtt: NETWORK.latency, bytes: 0 })
        return page.evaluate(async ([engine, { text, offset, language }]) => {
          const start = performance.now()
          window.start(engine, 'worker')
          await window.ask(text, offset, language)
          return performance.now() - start
        }, [engine, sample(LANGUAGES[engine][0], 1)])
      }
      cold.push(await first())
      sent = srv.net.bytes
      // Compiled code is cached only after a few visits.
      for (let k = 0; k < 3; k++) await first()
      cached.push(await first())
      await context.close()
    }
    rows.push([engine, (sent / 1000).toFixed(0), median(cold).toFixed(0), median(cached).toFixed(0)])
  }
  Object.assign(srv.net, { rate: 0, rtt: 0 })
  table(['engine', 'kB sent', 'first visit, ms', 'later, ms'], rows)
}

async function latency() {
  const rows = []
  const browser = await launch()
  for (const engine of ENGINES) for (const language of LANGUAGES[engine]) for (const rate of [1, CPU_SLOWDOWN]) {
    const page = await open(browser)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate })
    const { first, warm } = await page.evaluate(async ([engine, samples]) => {
      window.start(engine, 'main')
      let first
      const warm = []
      for (const { text, offset, language } of samples) {
        const { ms } = await window.ask(text, offset, language)
        first ??= ms
        const times = []
        // Each time another text, as when typing.
        for (let i = 0; i < 12; i++) times.push((await window.ask(' '.repeat(i % 3) + '\n' + text, offset + 1 + (i % 3), language)).ms)
        warm.push(times)
      }
      return { first, warm }
    }, [engine, [1, 10, 50].map((kb) => sample(language, kb))])
    rows.push([`${engine}, ${language}, ${rate}x`, first.toFixed(0), ...warm.map((times) => median(times).toFixed(1))])
    await page.close()
  }
  await browser.close()
  table(['engine, language, slowdown', 'first, ms', '1 KB', '10 KB', '50 KB'], rows)
}

/** What the page's process grows by. Its workers are in it. */
async function memory() {
  if (!existsSync('/proc/self/smaps_rollup')) return console.log('\nMemory is only measured on Linux.')
  const rows = []
  for (const engine of ENGINES) {
    const grown = []
    for (let i = 0; i < 3; i++) {
      const browser = await launch()
      const page = await open(browser)
      const session = await browser.newBrowserCDPSession()
      const used = async () => {
        const { processInfo } = await session.send('SystemInfo.getProcessInfo')
        return Math.max(...processInfo.filter((p) => p.type === 'renderer').map((p) => +/^Pss:\s+(\d+)/m.exec(readFileSync(`/proc/${p.id}/smaps_rollup`, 'utf8'))[1])) / 1000
      }
      await wait(500)
      const before = await used()
      await page.evaluate(async ([engine, samples]) => {
        window.start(engine, 'worker')
        for (const { text, offset, language } of samples) for (let i = 0; i < 10; i++) await window.ask(' '.repeat(i) + text, offset + i, language)
      }, [engine, LANGUAGES[engine].map((language) => sample(language, 10))])
      await wait(2000)
      grown.push(await used() - before)
      await browser.close()
    }
    rows.push([engine, median(grown).toFixed(0)])
  }
  table(['engine', 'MB more'], rows)
}

/** Whether the right name is among the first eight, in the app and from the servers. */
async function quality() {
  const browser = await launch()
  const servers = await open(browser)
  const bare = (name) => name.replace(/^[@.:]+/, '')
  const fromServer = async (engine, language, text) => {
    const names = await servers.evaluate(async ([engine, text, language]) => {
      if (window.engine !== engine) window.start(window.engine = engine, 'worker')
      return (await window.ask(text, text.length, language)).names
    }, [engine, text, language])
    const prefix = /[\w$-]*$/.exec(text)[0].toLowerCase()
    return names.map(bare).filter((name) => name.toLowerCase().startsWith(prefix)).slice(0, 8)
  }
  const inApp = async (url, language, text) => {
    const page = await browser.newPage()
    await page.goto(url)
    const panes = page.locator('.code textarea')
    await panes.first().fill(HTML)
    const pane = panes.nth(['html', 'css', 'js'].indexOf(language))
    await pane.focus()
    await page.waitForFunction(() => document.activeElement.hasAttribute('aria-autocomplete'))
    await pane.fill((language === 'html' ? HTML : '') + text.slice(0, -1))
    await page.keyboard.press('Control+End')
    await page.keyboard.type(text.at(-1))
    const options = page.locator('.code-suggestions:popover-open [role=option]')
    await options.first().waitFor({ timeout: 1000 }).catch(() => {})
    const names = await options.allTextContents()
    await page.close()
    return names
  }
  const apps = await Promise.all((builds.length ? builds : ['../../dist']).map(async (path) => ({ path, ...await serveApp(path) })))
  const columns = [
    ...apps.map(({ path, url }) => [path, (language, text) => inApp(url, language, text)]),
    ['server', (language, text) => fromServer(language === 'js' ? 'ts6' : language, language, text)],
    ['server, TypeScript 7', (language, text) => (language === 'js' ? fromServer('ts7', language, text) : null)],
  ]
  const totals = columns.map(() => 0)
  const rows = []
  for (const [language, text, wanted] of CASES) {
    const row = [`${language} \`${text.split('\n').at(-1)}\``]
    for (const [i, [, ask]] of columns.entries()) {
      const names = await ask(language, text)
      if (names?.includes(wanted)) totals[i]++
      row.push(names ? (names.includes(wanted) ? 'yes' : 'no') : '')
    }
    rows.push(row)
  }
  const js = CASES.filter(([language]) => language === 'js').length
  rows.push([`of ${CASES.length} (TypeScript 7: of ${js})`, ...totals])
  table(['typed', ...columns.map(([name]) => name)], rows)
  for (const app of apps) app.close()
  await browser.close()
}

const parts = { size, startup, latency, memory, quality }
for (const [name, measure] of Object.entries(parts)) if (!only || only === name) await measure()
srv.close()
