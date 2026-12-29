// How the app holds up when people zoom in or make their text larger: desktop, tablet and phone, in each view.
//   npm run build && node bench/text-size/audit.mjs dist <folder for pictures and results.json> [part of a device and mode]
//   ENGINE=webkit takes WebKit, if it is installed. It has page zoom, and `ios-200`: the setting of an iPhone, played by
//   this script, because only Apple's own WebKit knows `-apple-system-body`.
// Page zoom is a smaller window with more device pixels, as browsers do it. Larger text is the browser's default font
// size, set through Chromium's own setting (Page.setFontSizes), so rem and media queries follow it as they do for people.
import { mkdirSync, writeFileSync } from 'node:fs'
import * as playwright from 'playwright'
import { serve } from '../lib/serve.mjs'

const [dist = 'dist', out = 'text-size'] = process.argv.slice(2)
const only = process.argv[4]
mkdirSync(out, { recursive: true })

const DEVICES = {
  desktop: { width: 1280, height: 1024 },
  'tablet-tall': { width: 820, height: 1180, touch: true },
  'tablet-wide': { width: 1180, height: 820, touch: true },
  phone: { width: 390, height: 844, touch: true },
  'phone-small': { width: 360, height: 640, touch: true },
  'phone-wide': { width: 844, height: 390, touch: true },
}
const MODES = {
  normal: { zoom: 1, text: 16 },
  'zoom-200': { zoom: 2, text: 16 },
  'zoom-400': { zoom: 4, text: 16, on: ['desktop'] },
  'text-130': { zoom: 1, text: 21 },
  'text-200': { zoom: 1, text: 32 },
  'ios-200': { zoom: 1, text: 16, ios: 34 },
}
const editor = (page, name) => page.getByRole('textbox', { name: `${name} code` })
const VIEWS = {
  code: async () => {},
  suggestions: async (page) => {
    const css = editor(page, 'CSS')
    await css.focus()
    await page.waitForFunction(() => document.querySelector('#css textarea').hasAttribute('aria-autocomplete'))
    await css.evaluate((a) => a.setSelectionRange(a.value.length, a.value.length))
    await page.keyboard.type('\np { backg')
    await page.getByRole('listbox').waitFor()
  },
  // The keyboard of a phone or tablet takes about 40% of the height, or half of it on its side.
  typing: async (page) => {
    if (!await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) return
    await editor(page, 'CSS').focus()
    const { width, height } = page.viewportSize()
    await page.setViewportSize({ width, height: Math.round(height * (width > height ? 0.5 : 0.6)) })
    await page.keyboard.press('Control+End')
  },
  // As someone else sees a shared dot that brings its replay.
  visitor: async (page) => {
    await page.waitForFunction(() => location.hash.includes('dot=1'))
    const link = page.url()
    await page.evaluate(() => { localStorage.clear(); history.replaceState(null, '') })
    await page.goto('about:blank')
    await page.goto(link)
    await page.locator('.keys').waitFor({ state: 'attached' })
    await page.evaluate(() => document.querySelector('#app').setAttribute('data-replay', ''))
  },
  error: async (page) => {
    await editor(page, 'JS').fill('document.querySelector(".missing").textContent = 1')
    await page.locator('.error').waitFor()
  },
  dots: async (page) => { await page.getByRole('button', { name: 'dotsixteen, dots' }).click(); await page.locator('#dots[open]').waitFor() },
  search: async (page) => { await page.keyboard.press('Control+k'); await page.locator('#dots[open]').waitFor(); await page.keyboard.type('>') },
  copied: async (page) => {
    await page.evaluate(() => { navigator.clipboard.write = async ([item]) => { await item.getType('text/plain') } })
    await page.locator('.copy').click(); await page.locator('.more[open]').waitFor()
  },
  login: async (page) => { await page.keyboard.press('Control+k'); await page.locator('#dots[open]').waitFor(); await page.keyboard.type('>log in'); await page.keyboard.press('Enter'); await page.locator('#account[open]').waitFor() },
  result: async (page) => { await page.getByRole('separator').press('Enter') },
}

/** Knows the font of the system, at this size. It is 17px if nobody has changed it. */
const playIphone = (size) => {
  const supports = CSS.supports.bind(CSS)
  CSS.supports = (...query) => /-apple-system-body|touch-callout/.test(query.join()) || supports(...query)
  const native = window.getComputedStyle.bind(window)
  window.getComputedStyle = (el, ...rest) => el === document.documentElement && document.currentScript ? { fontSize: `${size}px` } : native(el, ...rest)
}

/** What a person would miss: measured in the page. */
const measure = () => {
  const shown = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })
  const name = (e) => e.ariaLabel || e.textContent.trim().slice(0, 40) || e.className
  const root = document.querySelector('dialog[open]') ?? document.body
  const cut = [...root.querySelectorAll('button, a, h1, h2, h3, p, label, span, input, select, kbd, [role=slider], [role=option]')].filter((e) => {
    if (!shown(e) || e.closest('.spoken, .skip, .code, svg, .picture, .readout') || /inset/.test(getComputedStyle(e).clipPath)) return false
    if (!e.textContent.trim() && !e.value) return false
    const s = getComputedStyle(e)
    return (s.overflowX !== 'visible' || e.matches('input')) && e.scrollWidth > e.clientWidth + 1
  }).map((e) => `${name(e)} (${e.clientWidth} of ${e.scrollWidth}px)`)
  const off = [...root.querySelectorAll('button, a, input, select, [role=slider], [role=separator]')].filter((e) => {
    if (!shown(e) || e.closest('.skip')) return false
    const r = e.getBoundingClientRect()
    return r.right > innerWidth + 1 || r.left < -1
  }).map(name)
  const text = document.querySelector('#html .code')
  const lh = parseFloat(getComputedStyle(text).lineHeight)
  const s = getComputedStyle(document.querySelector('#html .code-ruler'))
  const c = new OffscreenCanvas(1, 1).getContext('2d')
  c.font = `${s.fontSize} ${s.fontFamily}`
  const sheet = document.querySelector('.code-sheet')
  const h2 = document.querySelector('#html h2').offsetHeight
  const result = document.querySelector('.preview').getBoundingClientRect()
  const title = document.querySelector('.title')
  return {
    wide: document.querySelector('#app').hasAttribute('data-wide'),
    sideways: document.documentElement.scrollWidth - innerWidth, scrolls: document.documentElement.scrollHeight - innerHeight,
    font: parseFloat(s.fontSize),
    columns: Math.floor((document.querySelector('#html .code-ruler').clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)) / c.measureText('W').width),
    rows: +((sheet.clientHeight - h2) / lh).toFixed(1),
    result: [Math.round(result.width), Math.round(result.height)],
    title: title.clientWidth, cut, off,
    small: Math.min(...[...document.querySelectorAll('body *')].filter((e) => shown(e) && !e.closest('.picture, svg') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize))),
  }
}

const server = await serve(dist)
const browser = await playwright[process.env.ENGINE ?? 'chromium'].launch()
const how = (mode) => MODES[mode]
const engine = process.env.ENGINE ?? 'chromium'
const jobs = Object.entries(DEVICES).flatMap(([device, size]) => Object.entries(MODES)
  .filter(([mode, { on }]) => (!on || on.includes(device)) && (engine === 'chromium' ? !how(mode).ios : how(mode).text === 16) && (!only || `${device} ${mode}`.includes(only)))
  .flatMap(([mode, how]) => Object.keys(VIEWS).map((view) => ({ device, mode, view, ...size, ...how }))))

const run = async ({ device, mode, view, width, height, touch, zoom, text, ios }) => {
  const context = await browser.newContext({ viewport: { width: Math.round(width / zoom), height: Math.round(height / zoom) }, deviceScaleFactor: zoom, hasTouch: !!touch, isMobile: !!touch, serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(4000)
  if (text !== 16) await (await context.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: text, fixed: Math.round(text * 13 / 16) } })
  if (ios) await context.addInitScript(playIphone, ios)
  const row = { device, mode, view }
  try {
    await page.goto(server.url)
    await page.locator('.keys').waitFor({ state: 'attached' })
    // By script: where the title has no room, nobody could type it.
    await page.locator('.title').evaluate((e) => { e.value = 'Bouncing ball'; e.dispatchEvent(new Event('input', { bubbles: true })) })
    await editor(page, 'HTML').fill('<h1>Hello, dots</h1>\n<p class="intro">A ball that bounces when you click it.</p>\n<button id="ball">Bounce</button>')
    await editor(page, 'CSS').fill('body { font-family: system-ui; padding: 1rem }\nbutton { font-size: 1.25rem; color: rebeccapurple }')
    await editor(page, 'JS').fill('ball.addEventListener("click", () => ball.animate({ translate: "0 -1rem" }, 300))')
    // On a touch screen the bar shows other keys while an editor has the focus.
    await page.evaluate(() => document.activeElement.blur())
    await VIEWS[view](page)
    await page.waitForTimeout(500)
    Object.assign(row, await page.evaluate(measure))
    await page.screenshot({ path: `${out}/${device}.${mode}.${view}.png` })
  } catch (e) {
    row.failed = e.message.split('\n').slice(0, 6).join(' ').slice(0, 400)
    await page.screenshot({ path: `${out}/${device}.${mode}.${view}.failed.png` }).catch(() => {})
  }
  await context.close()
  return row
}
const results = []
let next = 0
await Promise.all(Array.from({ length: 10 }, async () => { while (next < jobs.length) { const i = next++; results[i] = await run(jobs[i]) } }))
await browser.close()
server.close()
writeFileSync(`${out}/results.json`, JSON.stringify(results, null, 1))
for (const r of results) console.log([r.device, r.mode, r.view].join(' ').padEnd(34), r.failed ?? `${r.wide ? 'wide' : 'tall'} side ${r.sideways} down ${r.scrolls} font ${r.font} min ${r.small} ${r.columns}x${r.rows} result ${r.result} title ${r.title}${r.cut.length ? `\n     cut: ${r.cut.join(' | ')}` : ''}${r.off.length ? `\n     off: ${r.off.join(' | ')}` : ''}`)
