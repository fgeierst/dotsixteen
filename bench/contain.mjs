// What CSS containment gains: the same page with a few more rules, one set at a time, against the page as it is.
//   npm run build && node bench/contain.mjs dist [--rounds=9] [--only=pattern of steps] [--variants=lines,skip] [--dot=small|large] [--json=file]
// Reads how long style, layout and paint took from Chromium's trace, because containment can change nothing else.
// `same` has no rules: what differs there is noise.
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { deflateRawSync } from 'node:zlib'
import { launch } from './lib/browser.mjs'
import { serve } from './lib/serve.mjs'
import { median, ratioCI } from './lib/stats.mjs'

const { values: args, positionals: [dist = 'dist'] } = parseArgs({ allowPositionals: true, options: { rounds: { type: 'string', default: '9' }, only: { type: 'string', default: '' }, variants: { type: 'string' }, dot: { type: 'string' }, json: { type: 'string' } } })

const areas = '.preview,.sheet,.code-sheet{contain:strict}.bar{contain:layout style}'
const lines = '.code-lines,.code-gutter{contain:content}.code-lines>div{contain:content}'
const skip = '.code{content-visibility:auto}'
const dots = '.picture{contain:strict}.browse li,#palette-list [role=option]{content-visibility:auto;contain-intrinsic-height:auto 4.75rem}'
const VARIANTS = { base: '', same: '', areas, lines, skip, dots, all: areas + lines + skip + dots }
const names = args.variants ? ['base', 'same', ...args.variants.split(',')] : Object.keys(VARIANTS)

const pack = (dot) => '1' + deflateRawSync(JSON.stringify(dot)).toString('base64url')
const LINE = 'function area(w, h) {\n  // width times height\n  return `${w * h} px`\n}\n'
const HTML = '<main class="cards">\n' + '  <article class="card"><h2>Title</h2><p>Some text in a card</p><button>Buy</button></article>\n'.repeat(8) + '</main>\n'
const CSS = '.cards { display: grid; gap: 16px }\n' + '.card { padding: 12px }\n.card:hover { background: teal }\n'.repeat(5)
const SMALL = ['Small', HTML, CSS, LINE.repeat(8), '']
const LARGE = ['Large', HTML, CSS, LINE.repeat(Math.ceil(50_000 / LINE.length)), '']
const recent = Array.from({ length: 49 }, (_, i) => ({ id: `dot-${i}`, title: `Dot number ${i}`, link: pack([`Dot number ${i}`, HTML, `${CSS}/* ${i} */`, LINE.repeat(i), '']) }))

const caretIn = (page, f) => page.locator(`#${f} textarea`).evaluate((a) => {
  const middle = a.value.indexOf('\n', a.value.length / 2)
  a.blur()
  a.setSelectionRange(middle, middle)
  a.focus()
})
const keys = async (page, all) => {
  for (const key of all) {
    await page.keyboard.press(key)
    await page.waitForTimeout(35)
  }
}
const words = [...' // more words'].map((c) => (c === ' ' ? 'Space' : c))
const blur = (page) => page.evaluate(() => document.activeElement.blur())
/** `before` is not measured. */
const STEPS = {
  'type in JS': { before: (p) => caretIn(p, 'js'), run: (p) => keys(p, words) },
  'type in HTML': { before: (p) => caretIn(p, 'html'), run: (p) => keys(p, words) },
  'Enter in HTML': { before: (p) => caretIn(p, 'html'), run: (p) => keys(p, Array(10).fill('Enter')) },
  'type the title': { before: (p) => p.locator('.title').focus(), run: (p) => keys(p, [...'abcdefghij']) },
  scroll: { before: blur, run: async (p) => { await p.mouse.move(200, 400); for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, 500); await p.waitForTimeout(40) } } },
  'drag the divider': {
    before: async (p) => { await blur(p); await p.locator('.code-sheet').evaluate((s) => (s.scrollTop = 0)) },
    run: async (p) => {
      const { x, y, width } = await p.locator('[role=separator]').boundingBox()
      await p.mouse.move(x + width / 2, y + 300)
      await p.mouse.down()
      // And back, because the app keeps where it is.
      for (const i of [1, 2, 3, 4, 3, 2, 1, 0]) { await p.mouse.move(x + width / 2 + i * 20, y + 300); await p.waitForTimeout(40) }
      await p.mouse.up()
    },
  },
  'hide the code': { before: blur, run: (p) => p.locator('[role=separator]').press('Enter') },
  'show the code': { run: (p) => p.locator('[role=separator]').press('Enter') },
  theme: { run: (p) => p.evaluate(() => (document.documentElement.style.colorScheme = 'dark')) },
  'open the dots': { run: (p) => p.keyboard.press('Control+k'), settle: 700 },
  'search the dots': { run: (p) => keys(p, [...'card']), settle: 700 },
  'clear the search': { run: (p) => keys(p, Array(4).fill('Backspace')) },
  'close the dots': { run: (p) => p.keyboard.press('Escape') },
}
const PHASES = { style: ['UpdateLayoutTree'], layout: ['Layout'], paint: ['PrePaint', 'Paint', 'Layerize', 'Commit'] }

/** Milliseconds of each phase and step, in the process of the app. Steps are between two marks. */
function read(traceEvents) {
  const results = {}
  for (const start of traceEvents.filter((e) => e.name.startsWith('step:'))) {
    const end = traceEvents.find((e) => e.name === 'step-end' && e.pid === start.pid && e.tid === start.tid && e.ts > start.ts)
    const result = (results[start.name.slice(5)] = { total: 0 })
    for (const [phase, names] of Object.entries(PHASES)) {
      result[phase] = traceEvents.filter((e) => e.pid === start.pid && e.tid === start.tid && e.ph === 'X' && e.ts > start.ts && e.ts < end.ts && names.includes(e.name)).reduce((sum, e) => sum + e.dur / 1000, 0)
      result.total += result[phase]
    }
  }
  return results
}
const mark = (page, name) => page.evaluate((n) => { performance.mark(n) }, name)
const CATEGORIES = ['-*', 'devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing']
const use = (css) => {
  const id = 'contain'
  const el = document.getElementById(id) ?? document.head.appendChild(Object.assign(document.createElement('style'), { id }))
  el.textContent = css
}

// Without the service worker, which would answer in place of the server.
const temp = mkdtempSync(join(tmpdir(), 'contain-'))
cpSync(dist, temp, { recursive: true, filter: (path) => !path.endsWith('sw.js') })
const { url, close } = await serve(temp)
rmSync(temp, { recursive: true })
const browser = await launch()
const samples = Object.fromEntries(names.map((name) => [name, {}]))
for (const dot of [SMALL, LARGE]) {
  const size = dot[0].toLowerCase()
  if (args.dot && args.dot !== size) continue
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => { console.error(e); process.exit(1) })
  await page.goto(url)
  await page.evaluate(([recent, title, link]) => {
    const all = [{ id: 'own', title, link }, ...recent]
    localStorage.dots = JSON.stringify(all.map(({ id, title, link }, i) => ({ id, title, time: Date.now() - i * 3_600_000, size: link.length })))
    for (const { id, link } of all) localStorage[`dot:${id}`] = link
  }, [recent, dot[0], pack(dot)])
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const open = async () => {
    await page.goto('about:blank')
    await page.goto(`${url}/#dot=${pack(dot)}`)
    await page.waitForFunction(() => performance.getEntriesByName('preview-painted').length)
  }
  await open()
  await page.locator('.keys').waitFor({ state: 'attached' })
  await caretIn(page, 'js')
  await page.waitForTimeout(1500)
  const steps = Object.entries(STEPS).filter(([name]) => new RegExp(args.only).test(name))
  const first = await page.evaluate(() => [...document.querySelectorAll('.code textarea, .title')].map((a) => a.value))
  for (let round = 0; steps.length && round <= Number(args.rounds); round++) {
    // In another order each time, so that a machine that gets slower hits all alike.
    const at = round % names.length
    for (const name of [...names.slice(at), ...names.slice(0, at)]) {
      await page.evaluate(use, VARIANTS[name])
      await browser.startTracing(page, { categories: CATEGORIES })
      for (const [step, { before, run, settle = 150 }] of steps) {
        await before?.(page)
        await page.waitForTimeout(100)
        await mark(page, `step:${step}`)
        await run(page)
        await page.waitForTimeout(settle)
        await mark(page, 'step-end')
      }
      const found = read(JSON.parse(await browser.stopTracing()).traceEvents)
      // The first is a warm-up.
      if (round) for (const [step, sample] of Object.entries(found)) (samples[name][`${step}, ${size}`] ??= []).push(sample)
      // As it was, for the next.
      await page.evaluate((first) => {
        document.documentElement.style.colorScheme = 'light'
        document.querySelectorAll('.code textarea, .title').forEach((a, i) => {
          if (a.value === first[i]) return
          a.value = first[i]
          a.dispatchEvent(new Event('input', { bubbles: true }))
        })
      }, first)
      await page.waitForTimeout(150)
    }
  }
  // Loading needs the rules in the page from the beginning.
  if (new RegExp(args.only).test('start')) {
    let css = ''
    await page.route((u) => u.pathname === '/', async (route) => {
      const response = await route.fetch()
      await route.fulfill({ response, body: (await response.text()).replace('<body>', () => `<style>${css}</style><body><script>performance.mark('step:start')</script>`) })
    })
    for (let round = 0; round <= Number(args.rounds); round++) {
      for (const name of round % 2 ? names.toReversed() : names) {
        css = VARIANTS[name]
        await page.goto('about:blank')
        await browser.startTracing(page, { categories: CATEGORIES })
        await open()
        await page.waitForTimeout(200)
        await mark(page, 'step-end')
        const { start } = read(JSON.parse(await browser.stopTracing()).traceEvents)
        if (round) (samples[name][`start, ${size}`] ??= []).push(start)
      }
    }
  }
  await context.close()
}
await browser.close()
close()
const builds = names.map((name) => ({ name, samples: samples[name] }))

const [base, ...others] = builds
const signed = (r) => `${r > 0 ? '+' : ''}${Math.round(r * 100)}`
console.log(`${args.rounds} rounds, CPU 4x slower. Style + layout + paint in ms, medians. * is clear of the noise (95%).\n`)
console.log(`| | base: style + layout + paint | ${others.map((b) => b.name).join(' | ')} |\n|:--|--:|${others.map(() => '--:|').join('')}`)
for (const [step, all] of Object.entries(base.samples)) {
  const m = (samples, key) => median(samples.map((s) => s[key]))
  const cells = others.map(({ samples }) => {
    const [now, was] = [samples[step], all].map((s) => s.map((x) => x.total))
    const [lo, hi] = ratioCI(now, was)
    return `${median(now).toFixed(0)} (${signed(median(now) / median(was) - 1)}%)${lo > 0 || hi < 0 ? '*' : ''}`
  })
  console.log(`| ${step} | ${m(all, 'total').toFixed(0)}: ${['style', 'layout', 'paint'].map((k) => m(all, k).toFixed(0)).join(' + ')} | ${cells.join(' | ')} |`)
}
if (args.json) writeFileSync(args.json, JSON.stringify(builds.map(({ name, samples }) => ({ name, samples })), null, 2))
