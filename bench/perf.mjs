// Measures one build, or compares two. Modeled on Zed's tooling/perf: every metric has
// an importance, runs repeat until they are clear of the noise, and changes are judged
// against a baseline that ran at the same time on the same machine.
//
//   node bench/perf.mjs dist                    check budgets
//   node bench/perf.mjs builds/new builds/old   compare the first against the second
//   --only=startup|editing   --seconds=55 per phase   --json=file   --gate (exit 1 on a regression)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import { deflateRawSync, gzipSync } from 'node:zlib'
import { launch, openPage, taskMs, typeAndMeasure } from './lib/browser.mjs'
import { serve } from './lib/serve.mjs'
import { median, quantile, ratioCI } from './lib/stats.mjs'

// Budgets are for a 4x slower CPU and 4G. Times leave room for slower machines;
// bytes do not vary, so they are tight. Raise one only with a reason in the commit.
const METRICS = {
  'startup bytes (gz)': { importance: 'critical', budget: 25_000 },
  'first paint ms': { importance: 'critical', budget: 600 },
  'editors ready ms': { importance: 'critical', budget: 700 },
  'result painted ms': { importance: 'critical', budget: 1000 },
  'startup main thread ms': { importance: 'important', budget: 500 },
  'typing ms/key': { importance: 'critical', budget: 50 },
  'typing latency p95 ms': { importance: 'important', budget: 60 },
  'typing ms/key, 50 KB dot': { importance: 'important', budget: 100 },
  'CSS edit to result ms': { importance: 'important', budget: 100 },
  'HTML edit to result ms': { importance: 'important', budget: 100 },
  'JS edit to result ms': { importance: 'important', budget: 200 },
}
/** The same for each file that loads later, by its name without the hash: about 3% above what it had. A file that is not listed fails. */
const LATER = {
  account: 12_000,
  assets: 1_200,
  at: 2_000,
  attachments: 3_900,
  complete: 14_700,
  element: 900,
  'files-runtime': 2_500,
  follow: 1_200,
  format: 25_300,
  libraries: 500,
  list: 8_100,
  palette: 38_800,
  types: 72_500,
  'types-rare': 22_100,
  worker: 4_200,
}
const laterMetric = (name) => `${name} bytes (gz)`
for (const [name, budget] of Object.entries(LATER)) METRICS[laterMetric(name)] = { importance: 'important', budget }

/** A change must be at least this large, and clear of the noise, to count. */
const THRESHOLD = { critical: 0.05, important: 0.1 }

const { values: args, positionals: dirs } = parseArgs({
  allowPositionals: true,
  options: { seconds: { type: 'string', default: '55' }, json: { type: 'string' }, gate: { type: 'boolean' }, only: { type: 'string' } },
})
if (!dirs.length || !dirs.every((d) => existsSync(join(d, 'index.html')))) {
  console.error('Usage: node bench/perf.mjs <build> [baseline build]; build them first')
  process.exit(2)
}

const link = (dot) => '/#dot=1' + deflateRawSync(JSON.stringify(dot)).toString('base64url')
const LINE = 'function area(w, h) {\n  // width times height\n  return `${w * h} px`\n}\n'
const SMALL = link(['Small', '<h1 id="t">Hi</h1>\n<p>there</p>\n', 'h1 { color: teal }\n', LINE.repeat(8)])
const LARGE = link(['Large', '<h1 id="t">Hi</h1>', 'h1 { color: teal }\n', LINE.repeat(Math.ceil(50_000 / LINE.length))])

const at = (page, name) =>
  page.waitForFunction((n) => performance.getEntriesByName(n).at(-1)?.startTime, name).then((h) => h.jsonValue())

async function measureStartup(browser, url) {
  const { page, cdp, context } = await openPage(browser)
  await page.goto(url + SMALL)
  const result = {
    'result painted ms': await at(page, 'preview-painted'),
    'startup main thread ms': await taskMs(cdp),
    'editors ready ms': await at(page, 'editors-ready'),
    'first paint ms': await at(page, 'first-contentful-paint'),
  }
  await context.close()
  return result
}

async function measureEditing(browser, url) {
  const { page, cdp, context, errors } = await openPage(browser, { network: null })
  await page.goto(url + SMALL)
  await at(page, 'preview-painted')
  await page.waitForTimeout(600) // The worker has started by now.
  const focus = (field) => page.evaluate(async (f) => {
    const area = document.querySelector(`[aria-label="${f} code"]`)
    // In older builds a dot from a link opens on its result. Some have a button for this, newer ones the divider.
    if (!area.checkVisibility()) ([...document.querySelectorAll('button')].find((b) => b.textContent === 'Code' || (b.textContent === f && b.checkVisibility())) ?? document.querySelector('[role=separator]')).click()
    await document.activeViewTransition?.finished
    const middle = area.value.indexOf('\n', area.value.length / 2)
    area.focus()
    area.setSelectionRange(middle, middle)
  }, field)
  /** From a key press until the result shows it. */
  const editToResult = async (field, mark) => {
    await focus(field)
    await page.evaluate((m) => {
      performance.clearMarks(m)
      addEventListener('keydown', (e) => (window.pressed = e.timeStamp), { capture: true, once: true })
    }, mark)
    await page.keyboard.press('Space')
    return (await at(page, mark)) - (await page.evaluate(() => window.pressed))
  }
  const result = {}
  await focus('JS')
  const typing = await typeAndMeasure(page, cdp, ' // words', 30, 400)
  result['typing ms/key'] = typing.cost
  result['typing latency p95 ms'] = quantile(typing.latency, 0.95)
  result['CSS edit to result ms'] = await editToResult('CSS', 'patch-painted')
  result['HTML edit to result ms'] = await editToResult('HTML', 'patch-painted')
  result['JS edit to result ms'] = await editToResult('JS', 'preview-painted')

  await page.goto('about:blank')
  await page.goto(url + LARGE)
  await at(page, 'preview-painted')
  await page.waitForTimeout(600)
  await focus('JS')
  result['typing ms/key, 50 KB dot'] = (await typeAndMeasure(page, cdp, ' // words', 30, 400)).cost
  if (errors.length) throw new Error(errors.join('\n'))
  await context.close()
  return result
}

const sizeOf = (path) => gzipSync(readFileSync(path), { level: 9 }).length
/** By metric. Files with the same name count together. */
function sizes(dir) {
  // Everything needed before the dot shows: the page, and the entry if that is not in it. All else comes later.
  const found = { 'startup bytes (gz)': sizeOf(join(dir, 'index.html')) }
  for (const file of readdirSync(join(dir, 'assets'))) {
    const name = file.replace(/-[\w-]{8}\.\w+$/, '')
    const metric = name === 'index' ? 'startup bytes (gz)' : laterMetric(name)
    METRICS[metric] ??= { importance: 'important', budget: 0 }
    found[metric] = (found[metric] ?? 0) + sizeOf(join(dir, 'assets', file))
  }
  return Object.fromEntries(Object.entries(found).map(([metric, size]) => [metric, [size]]))
}

const builds = await Promise.all(dirs.slice(0, 2).map(async (dir) => ({
  name: dir === 'dist' ? 'dist' : basename(dir),
  ...(await serve(dir)),
  samples: sizes(dir),
})))

const browser = await launch()
const rounds = {}
for (const [phase, measure] of Object.entries({ startup: measureStartup, editing: measureEditing })) {
  if (args.only && args.only !== phase) continue
  const deadline = Date.now() + Number(args.seconds) * 1000
  let round = 0
  for (; round < 5 || Date.now() < deadline; round++) {
    // Interleaved, and in alternating order, so that machine drift hits both builds equally.
    for (const build of round % 2 ? builds.toReversed() : builds) {
      const sample = await measure(browser, build.url)
      if (round === 0) continue // Warm-up: the browser's own caches.
      for (const [name, value] of Object.entries(sample)) (build.samples[name] ??= []).push(value)
    }
  }
  rounds[phase] = round - 1
}
await browser.close()
builds.forEach((b) => b.close())

const fmt = (n) => (n >= 1000 ? Math.round(n).toLocaleString('en') : n.toFixed(1))
const pct = (r) => `${r > 0 ? '+' : ''}${(r * 100).toFixed(1)}%`
const [head, base] = builds
let failed = false

console.log(`Rounds: ${JSON.stringify(rounds)}. CPU 4x slower, 4G. Medians; lower is better.\n`)
console.log(base ? `| metric | ${head.name} | ${base.name} | change | 95% interval | |\n|:--|--:|--:|--:|--:|:--|` : '| metric | median | p95 | budget | |\n|:--|--:|--:|--:|:--|')
for (const [name, { importance, budget }] of Object.entries(METRICS)) {
  const a = head.samples[name]
  if (!a) continue
  if (base) {
    const b = base.samples[name]
    if (!b) {
      console.log(`| ${name} (${importance}) | ${fmt(median(a))} | | | | new |`)
      continue
    }
    const change = median(a) / median(b) - 1
    const [lo, hi] = ratioCI(a, b)
    const worse = lo > 0 && change > THRESHOLD[importance]
    const better = hi < 0 && change < -THRESHOLD[importance]
    failed ||= worse
    const verdict = worse ? '**slower**' : better ? 'faster' : lo > 0 || hi < 0 ? 'small' : 'noise'
    console.log(`| ${name} (${importance}) | ${fmt(median(a))} | ${fmt(median(b))} | ${pct(change)} | ${pct(lo)} to ${pct(hi)} | ${verdict} |`)
  } else {
    const over = median(a) > budget
    failed ||= over
    console.log(`| ${name} | ${fmt(median(a))} | ${fmt(quantile(a, 0.95))} | ${fmt(budget)} | ${over ? '**over budget**' : 'ok'} |`)
  }
}
if (args.json) writeFileSync(args.json, JSON.stringify(builds.map(({ name, samples }) => ({ name, samples })), null, 2))
if (failed && (args.gate || !base)) process.exit(1)
