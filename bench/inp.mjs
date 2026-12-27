// Interaction to Next Paint, for everything that can be done in the app. Plays a session with real input in Chromium and
// reads what the browser's Event Timing API reports, which is what INP is made of.
//
//   node bench/inp.mjs dist                    one build
//   node bench/inp.mjs builds/new builds/old   compare the first against the second, interleaved
//   --rounds=7   --only=text (of the name)   --cpu=4   --phone (a small touch screen)   --blame (what took the time)   --json=file
import { existsSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import { deflateRawSync } from 'node:zlib'
import { launch } from './lib/browser.mjs'
import { serve } from './lib/serve.mjs'
import { median, quantile, ratioCI } from './lib/stats.mjs'

const { values: args, positionals: dirs } = parseArgs({
  allowPositionals: true,
  options: { rounds: { type: 'string', default: '7' }, only: { type: 'string', default: '' }, cpu: { type: 'string', default: '4' }, phone: { type: 'boolean' }, blame: { type: 'boolean' }, json: { type: 'string' } },
})
if (!dirs.length || !dirs.every((d) => existsSync(join(d, 'index.html')))) {
  console.error('Usage: node bench/inp.mjs <build> [baseline build]; build them first')
  process.exit(2)
}

const pack = (dot) => '1' + deflateRawSync(JSON.stringify(dot)).toString('base64url')
const LINE = 'function area(w, h) {\n  // width times height\n  return `${w * h} px`\n}\n'
const HTML = '<main class="cards">\n' + '  <article class="card"><h2>Title</h2><p>Some text in a card</p><button>Buy</button></article>\n'.repeat(8) + '</main>\n'
const CSS = 'body { margin: 2rem; font: 1rem/1.5 system-ui }\n.cards { display: grid; gap: 16px; grid-template-columns: repeat(3, 1fr) }\n' + '.card { padding: 12px; border: 1px solid #ccc; border-radius: 8px }\n.card:hover { background: teal }\n'.repeat(5)
const SMALL = ['Cards', HTML, CSS, LINE.repeat(8)]
const LARGE = ['Large', HTML, CSS, LINE.repeat(Math.ceil(50_000 / LINE.length))]

/** Someone who has used the app for a while. */
const recent = Array.from({ length: 30 }, (_, i) => ({ id: `dot-${i}`, title: `Dot number ${i}`, link: pack([`Dot number ${i}`, HTML, CSS + `/* ${i} */`, LINE.repeat(i)]) }))

/** Runs in the page before anything else. */
function observe(recent) {
  if (self !== top || location.protocol === 'about:') return
  if (!localStorage.dots) {
    localStorage.dots = JSON.stringify(recent.map(({ id, title, link }, i) => ({ id, title, time: Date.now() - (i + 1) * 3_600_000, size: link.length })))
    for (const { id, link } of recent) localStorage[`dot:${id}`] = link
  }
  window.seen = { events: [], frames: [] }
  new PerformanceObserver((l) => seen.events.push(...l.getEntries().filter((e) => e.interactionId).map(({ name, interactionId: id, startTime, processingStart, processingEnd, duration }) => ({ name, id, startTime, processingStart, processingEnd, duration }))))
    .observe({ type: 'event', durationThreshold: 16, buffered: true })
  new PerformanceObserver((l) => seen.frames.push(...l.getEntries().map((f) => ({
    start: f.startTime, duration: f.duration, render: f.renderStart, style: f.styleAndLayoutStart, blocking: f.blockingDuration,
    scripts: f.scripts.map((s) => ({ invoker: s.invoker, fn: s.sourceFunctionName, ms: s.duration, layout: s.forcedStyleAndLayoutDuration })),
  })))).observe({ type: 'long-animation-frame', buffered: true })
}

const area = (page, f) => page.locator(`#${f} textarea`)
const caretIn = (page, f) => area(page, f).evaluate((a) => {
  const middle = a.value.indexOf('\n', a.value.length / 2)
  // The browser scrolls to the caret on focus, as if someone had gone there.
  a.blur()
  a.setSelectionRange(middle, middle)
  a.focus()
})
const keys = (text) => async (page) => {
  for (const key of text) {
    await page.keyboard.type(key)
    await page.waitForTimeout(80)
  }
}
/** With the on-screen keyboard there is no divider. */
const leave = (page) => page.evaluate(() => document.activeElement.blur())
const press = (key) => (page) => page.keyboard.press(key)
/** Where it is, whatever lies over it: a textarea lies over the painted code. */
const tap = (selector) => async (page) => {
  const box = await page.locator(selector).first().boundingBox()
  if (!box) throw new Error(`Nothing to tap: ${selector}`)
  const { x, y, width, height } = box
  await (args.phone ? page.touchscreen : page.mouse)[args.phone ? 'tap' : 'click'](x + width / 2, y + height / 2)
}

/** The first dot can be read: not only there, but still faded out. */
const dotsShow = () => [...document.querySelectorAll('#dots[open] li:has(.tile)')].some((row) => getComputedStyle(row).opacity > 0.5)

/** In this order. `before` is not measured. `shows`: when what was asked for is on screen. INP does not wait for that, if it comes in a later frame. */
const SESSION = [
  { name: 'type in HTML', before: (p) => caretIn(p, 'html'), run: keys(' <p>word') },
  { name: 'type in CSS', before: (p) => caretIn(p, 'css'), run: keys(' .a{gap:1') },
  { name: 'type in JS', before: (p) => caretIn(p, 'js'), run: keys(' let wo = 1') },
  { name: 'Enter', run: press('Enter') },
  { name: 'Tab', run: press('Tab') },
  { name: 'undo by key', run: press('Control+z') },
  { name: 'undo by knob', run: tap('.bar .knob') },
  { name: 'format code', shows: () => document.querySelector('#js textarea').value !== before, before: (p) => caretIn(p, 'js'), run: press('Control+s'), settle: 800 },
  { name: 'tap a number', before: (p) => area(p, 'css').evaluate((a) => { a.closest('.code-sheet').scrollTop = a.closest('section').offsetTop }), run: tap('#css .code-lines .number') },
  { name: 'turn its knob', before: (p) => p.locator('.patch .knob').focus(), run: press('ArrowUp') },
  { name: 'type the title', before: (p) => p.locator('.title').focus(), run: keys('abc') },
  { name: 'copy link', shows: () => !!document.querySelector('.more[open]'), run: tap('.copy') },
  { name: 'one language alone', shows: () => !!document.querySelector('[data-folded]'), before: (p) => p.keyboard.press('Escape'), run: tap('#css-label') },
  { name: 'all languages', run: tap('#css-label') },
  { name: 'result alone', before: leave, shows: () => document.querySelector('main').dataset.view === 'result', run: tap('[role=separator]') },
  { name: 'code again', run: tap('[role=separator]') },
  { name: 'open the dots, first', shows: dotsShow, run: tap('.logo'), settle: 1000 },
  { name: 'close the dots', shows: () => !document.querySelector('#dots[open]'), run: press('Escape') },
  { name: 'open the dots, again', shows: dotsShow, run: press('Control+k'), settle: 1000 },
  { name: 'search the dots', run: keys('card') },
  { name: 'next result', run: press('ArrowDown') },
  { name: 'theme', shows: () => document.documentElement.style.colorScheme === 'dark', before: async (p) => { await p.locator('#palette-search').fill('>dark'); await p.waitForTimeout(500) }, run: press('Enter'), settle: 1000 },
  { name: 'replay', shows: () => document.querySelector('.play').hasAttribute('data-on'), run: tap('.play'), settle: 800 },
  { name: 'end the replay', run: press('Escape'), settle: 1000 },
  { name: 'type in JS, 50 KB', open: LARGE, before: (p) => caretIn(p, 'js'), run: keys(' let wo = 1') },
  { name: 'Enter, 50 KB', open: LARGE, run: press('Enter') },
  { name: 'undo by key, 50 KB', open: LARGE, run: press('Control+z') },
  { name: 'type in CSS, 50 KB', open: LARGE, before: (p) => caretIn(p, 'css'), run: keys(' .a{gap:1') },
  { name: 'result alone, 50 KB', before: leave, shows: () => document.querySelector('main').dataset.view === 'result', open: LARGE, run: tap('[role=separator]') },
  { name: 'code again, 50 KB', open: LARGE, run: tap('[role=separator]') },
  { name: 'open the dots, 50 KB', shows: dotsShow, open: LARGE, run: tap('.logo'), settle: 1000 },
]

const blame = {}
async function play(browser, url, build) {
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], ...(args.phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } }) })
  await context.addInitScript(observe, recent)
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const cdp = await context.newCDPSession(page)
  const result = {}
  let open
  for (const step of SESSION) {
    if (args.only && !step.name.includes(args.only)) continue
    const dot = step.open ?? SMALL
    if (open !== dot) {
      open = dot
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
      await page.goto('about:blank')
      // Known here, so that it opens on its code.
      await page.goto(url)
      await page.evaluate(([id, title, link]) => {
        localStorage.dots = JSON.stringify([{ id, title, time: Date.now(), size: link.length }, ...JSON.parse(localStorage.dots).filter((d) => d.id !== id)])
        localStorage[`dot:${id}`] = link
        location.hash = `dot=${link}`
      }, [`own-${dot[0]}`, dot[0], pack(dot)])
      await page.waitForTimeout(300)
      await page.locator('.keys').waitFor({ state: 'attached' }) // All that loads after a second is there.
      await area(page, 'js').focus()
      await page.waitForTimeout(1200)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(args.cpu) })
      await page.waitForTimeout(500)
    }
    await step.before?.(page)
    await page.waitForTimeout(250)
    await page.evaluate((shows) => {
      seen.events.length = seen.frames.length = 0
      seen.shown = undefined
      if (!shows) return
      const [before, done] = [document.querySelector('#js textarea').value, (0, eval)(`(before) => (${shows})()`)]
      const start = (e) => {
        for (const type of ['keydown', 'pointerup']) removeEventListener(type, start, true)
        // Looked up last in each frame, before it is painted.
        const check = () => queueMicrotask(() => {
          if (!done(before)) return requestAnimationFrame(check)
          const { port1, port2 } = new MessageChannel()
          port1.onmessage = () => (seen.shown = performance.now() - e.timeStamp)
          port2.postMessage(0)
        })
        requestAnimationFrame(check)
      }
      // A tap counts from when the finger is up.
      for (const type of ['keydown', 'pointerup']) addEventListener(type, start, true)
    }, step.shows && String(step.shows))
    await step.run(page)
    await page.waitForTimeout(step.settle ?? 350)
    const { events, frames, shown } = await page.evaluate(() => seen)
    if (step.shows) result[`${step.name}: until it shows`] = Math.round(shown ?? NaN)
    // One interaction is several events, such as keydown and keyup. The longest counts.
    const all = Object.values(Object.groupBy(events, (e) => e.id)).map((of) => of.reduce((a, b) => (b.duration > a.duration ? b : a)))
    // The browser reports nothing below 16 ms, and rounds to 8.
    result[step.name] = all.length ? Math.max(...all.map((e) => e.duration)) : 8
    const worst = all.sort((a, b) => b.duration - a.duration)[0]
    if (worst && args.blame) {
      const { name, startTime, processingStart, processingEnd, duration } = worst
      const frame = frames.find((f) => f.start < startTime + duration && f.start + f.duration > processingStart)
      ;((blame[build] ??= {})[step.name] ??= []).push({ event: name, duration, delay: processingStart - startTime, handlers: processingEnd - processingStart, present: startTime + duration - processingEnd,
        rendering: frame ? frame.start + frame.duration - frame.render : 0, layout: frame?.style ? frame.start + frame.duration - frame.style : 0,
        scripts: (frame?.scripts ?? []).sort((a, b) => b.ms - a.ms).slice(0, 4).map((s) => `${s.invoker}${s.fn ? ` ${s.fn}` : ''} ${Math.round(s.ms)}${s.layout > 1 ? ` (layout ${Math.round(s.layout)})` : ''}`) })
    }
  }
  await context.close()
  if (errors.length) throw new Error(errors.join('\n'))
  return result
}

const builds = await Promise.all(dirs.slice(0, 2).map(async (dir) => ({ name: basename(dir), ...(await serve(dir)), samples: {} })))
const browser = await launch()
for (let round = 0; round < Number(args.rounds); round++) {
  for (const build of round % 2 ? builds.toReversed() : builds) {
    const sample = await play(browser, build.url, build.name)
    for (const [name, value] of Object.entries(sample)) (build.samples[name] ??= []).push(value)
    // Of the whole session: all of these are fewer than 50 interactions, so INP is the worst.
    ;(build.samples['INP of the session'] ??= []).push(Math.max(...Object.entries(sample).filter(([name]) => !name.includes('until it shows')).map(([, ms]) => ms)))
  }
}
await browser.close()
builds.forEach((b) => b.close())

const [head, base] = builds
const pct = (r) => `${r > 0 ? '+' : ''}${(r * 100).toFixed(0)}%`
console.log(`${args.rounds} rounds, CPU ${args.cpu}x slower${args.phone ? ', phone' : ''}. The longest interaction of each step in ms, median of the rounds.\n`)
console.log(base ? `| | ${head.name} | ${base.name} | change | 95% interval |\n|:--|--:|--:|--:|--:|` : '| | median | worst |\n|:--|--:|--:|')
for (const [name, a] of Object.entries(head.samples)) {
  const b = base?.samples[name]
  if (!b) console.log(`| ${name} | ${median(a)} | ${quantile(a, 1)} |`)
  else {
    const [lo, hi] = ratioCI(a, b)
    console.log(`| ${name} | ${median(a)} | ${median(b)} | ${pct(median(a) / median(b) - 1)} | ${pct(lo)} to ${pct(hi)} |`)
  }
}
if (args.blame) for (const [build, steps] of Object.entries(blame)) {
  console.log(`\n${build}: event, input delay + handlers + until presented; of that rendering, and style and layout to the end`)
  for (const [name, all] of Object.entries(steps)) {
    const m = (key) => Math.round(median(all.map((s) => s[key])))
    console.log(`- ${name}: ${all[0].event} ${m('delay')} + ${m('handlers')} + ${m('present')}; rendering ${m('rendering')}, layout ${m('layout')}; ${all[0].scripts.join(' | ')}`)
  }
}
if (args.json) writeFileSync(args.json, JSON.stringify(builds.map(({ name, samples }) => ({ name, samples })), null, 2))
