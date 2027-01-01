// Runs the built app in Chromium, for the tests of the app. Every scenario ends with a check by axe.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'
import { serve } from '../bench/lib/serve.mjs'

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

export const editor = (page, name) => page.getByRole('textbox', { name: `${name} code` })
export const endOfText = process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End'
export const result = (page) => page.frameLocator('iframe:not([inert])')
/** Saving is silent, so this looks into the link: it holds what the editors show. */
export const saved = (page) => page.evaluate(async () => {
  for (;; await new Promise((done) => setTimeout(done, 20))) {
    const link = location.hash.split('dot=1')[1]?.split('&')[0]
    if (!link) continue
    const bytes = Uint8Array.fromBase64(link, { alphabet: 'base64url' })
    const dot = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).json()
    if (dot.length === 4) dot.push('') // Without a README.
    if (dot.join() === [document.querySelector('.title'), ...document.querySelectorAll('.code textarea')].map((e) => e.value).join()) return
  }
})
/** Until something was announced. */
export const said = (page, text) => page.waitForFunction((t) => window.spoken.some((s) => s.includes(t)), text)

/** Tests run side by side but share the system's clipboard. Only the test that reads it may write to it. */
export const leaveClipboard = (page) => page.evaluate(() => { navigator.clipboard.write = async ([item]) => { await item.getType('text/plain') } })
/** Keeps it out of there too, in `window.copied`. */
export const catchCopies = (page) => page.evaluate(() => {
  navigator.clipboard.write = async ([item]) => { window.copied = await (await item.getType('text/plain')).text() }
})

/** What the app said with ariaNotify since the page loaded. */
export const spoken = (page) => page.evaluate(() => window.spoken)

/** Until nothing moves: axe would measure half-faded colors. */
export const settled = (page) => page.evaluate(async () => {
  await document.activeViewTransition?.finished
  // Those that follow scrolling never finish.
  await Promise.all(document.getAnimations().filter((a) => a.timeline === document.timeline).map((a) => a.finished.catch(() => {})))
})

/** Fails on any violation in what the page shows now. The dot itself is the author's responsibility. */
export async function accessible(page, view = 'at the end') {
  // Half a megabyte, so only where it is not there yet. The braces keep it from being sent back.
  if (!await page.evaluate(() => Boolean(window.axe))) await page.evaluate(`{ ${axe} }`)
  await settled(page)
  const violations = await page.evaluate(async () => {
    // Off by default: the first because it is experimental, the second because it is new in WCAG 2.2.
    const rules = { 'label-content-name-mismatch': { enabled: true }, 'target-size': { enabled: true } }
    const { violations } = await window.axe.run({ exclude: ['iframe'] }, { iframes: false, rules, resultTypes: ['violations'] })
    // Lets a list scroll that a combobox controls, but does not see that a textarea with aria-activedescendant does the same.
    const field = document.activeElement
    const list = field?.hasAttribute('aria-activedescendant') && field.getAttribute('aria-controls')
    const scroll = violations.find((v) => v.id === 'scrollable-region-focusable')
    if (scroll?.nodes.every((n) => n.target.join() === `#${list}`)) violations.splice(violations.indexOf(scroll), 1)
    // The two fields for Safari's arrows are hidden from screen readers, and take the focus only to hand it on at once.
    const hidden = violations.find((v) => v.id === 'aria-hidden-focus')
    if (hidden?.nodes.every((n) => document.querySelector(n.target.join()).matches('input.step'))) violations.splice(violations.indexOf(hidden), 1)
    // An editor goes under its heading as the sheet scrolls, and comes out again.
    const small = violations.find((v) => v.id === 'target-size')
    if (small?.nodes.every((n) => n.html.startsWith('<textarea'))) violations.splice(violations.indexOf(small), 1)
    return violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.html} ${n.failureSummary}`).join('\n')}`)
  })
  assert.deepEqual(violations, [], `axe, ${view}`)
}

/**
 * A page lives for a second or two here, too short for optimizing its code to pay off: this takes a tenth less CPU.
 * The first flag is Playwright's own, which these would replace.
 */
export const launch = () => chromium.launch({ args: ['--js-flags=--no-enable-lazy-source-positions,--max-optimized-bytecode-size=0,--single-threaded-gc'] })

/**
 * Call inside describe(). Returns `scenario`, which opens a page, runs the test, and fails on any uncaught error in it.
 * No service worker, unless `offline`: it would answer in place of the servers that tests play.
 * `checked`: the test runs axe itself, on all it shows.
 */
export function createScenarios() {
  let browser
  const srv = {}
  before(async () => {
    browser = await launch()
    Object.assign(srv, await serve('dist'))
  })
  after(async () => {
    await browser.close()
    srv.close()
  })
  const scenario = (name, fn, { path = '/', checked = false, offline = false, ...options } = {}) => test(name, { timeout: 30_000 }, async () => {
    const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], ...options })
    await context.addInitScript(() => {
      window.spoken = []
      window.urgent = []
      Document.prototype.ariaNotify = (message, { priority } = {}) => {
        window.spoken.push(message)
        if (priority === 'high') window.urgent.push(message)
      }
    })
    // Not Playwright's own way to block them: that throws in every dot, because of the sandbox.
    if (!offline) await context.addInitScript(() => { if (window.ServiceWorkerContainer) ServiceWorkerContainer.prototype.register = () => Promise.reject(new Error('Not in this test')) })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => { if (e.name !== 'SyntaxError' && !/srcdoc|dot\.js/.test(e.stack)) errors.push(e.message) }) // errors of the dot are fine
    try {
      await page.goto(srv.url + path)
      await result(page).locator('body').waitFor({ state: 'attached' }) // Empty, so not visible.
      await fn(page, context)
      if (!checked) for (const open of context.pages()) if (open.url().startsWith(srv.url)) await accessible(open)
      assert.deepEqual(errors, [])
    } finally {
      await context.close()
    }
  })
  return { scenario, srv, stranger: () => browser.newContext() }
}

export const press = async (page, name) => {
  await page.getByRole('button', { name, exact: true }).click()
  await settled(page)
}
/** A tap on the divider: the result alone, or the code again. */
export const tapDivider = async (page) => {
  await page.getByRole('separator').click()
  await settled(page)
}
/** Drags a knob by its middle, so slowly that each step is one. Does not let go if there is something to do `before`. */
export const slide = async (page, knob, dx, dy, before) => {
  const { x, y, width, height } = await knob.boundingBox()
  const [from, steps] = [[x + width / 2, y + height / 2], Math.ceil(Math.hypot(dx, dy) / 4)]
  await page.mouse.move(...from)
  await page.mouse.down()
  for (let i = 1; i <= steps; i++) {
    await page.waitForTimeout(12)
    await page.mouse.move(from[0] + (dx * i) / steps, from[1] + (dy * i) / steps)
  }
  await before?.()
  await page.mouse.up()
}
/** Drags to the right in four moves, 16 ms apart by their own clock: on a busy machine, the real ones come slower. */
export const flick = async (page, [x, y], by) => {
  const cdp = await page.context().newCDPSession(page)
  const start = Date.now() / 1000
  const mouse = (type, i) => cdp.send('Input.dispatchMouseEvent', { type, x: x + (by * i) / 4, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, timestamp: start + i * 0.016 })
  await mouse('mousePressed', 0)
  for (let i = 1; i <= 4; i++) await mouse('mouseMoved', i)
  await mouse('mouseReleased', 4)
  await cdp.detach()
}
/** Goes around the middle of something, clockwise from the top. */
export const circle = async (page, [x, y], degrees, radius = 18) => {
  const at = (d) => [x + radius * Math.sin((d * Math.PI) / 180), y - radius * Math.cos((d * Math.PI) / 180)]
  await page.mouse.move(...at(0))
  await page.mouse.down()
  for (let d = 0; d <= Math.abs(degrees); d += 6) await page.mouse.move(...at(d * Math.sign(degrees)))
  await page.mouse.up()
}
/** The knob for undo and redo. */
export const time = (page) => page.getByRole('slider', { name: 'Time' })
export const dots = (page) => page.getByRole('dialog', { name: 'Dots' })
export const closed = (page) => dots(page).waitFor({ state: 'hidden' })
/** By the logo. */
export const openDots = async (page) => {
  await page.getByRole('button', { name: 'dotsixteen, dots' }).click()
  await dots(page).waitFor()
  await settled(page)
  return dots(page)
}
/** By key, and searches. */
export const search = async (page, query = '') => {
  await page.keyboard.press('ControlOrMeta+k')
  await dots(page).waitFor()
  await page.keyboard.type(query)
}
/** Runs a command. */
export const run = async (page, query) => {
  await search(page, `>${query}`)
  await page.keyboard.press('Enter')
  await closed(page)
  await settled(page)
}
export const tile = (page, title) => dots(page).locator('.tile', { hasText: title })
export const remove = (page, title) => dots(page).getByRole('button', { name: `Delete ${title}`, exact: true })
export const newDot = async (page) => {
  await openDots(page)
  await tile(page, 'New dot').click()
  await page.waitForFunction(() => !location.hash && document.querySelector('.title') && !document.querySelector('#dots[open]'))
}
export const makeDot = async (page, title, html) => {
  await page.getByLabel('Dot title').fill(title)
  await editor(page, 'HTML').fill(html)
  await saved(page)
}
export const reopened = (page, title) => page.waitForFunction((t) => document.querySelector('.title')?.value === t && !document.querySelector('#dots[open]'), title)

const heights = new WeakMap()
/** As an on-screen keyboard does it with `interactive-widget=resizes-content`: the page gets shorter. */
export const keyboard = async (page, height) => {
  await page.locator('.keys').waitFor({ state: 'attached' }) // Loads after a second.
  const { width, height: now } = page.viewportSize()
  if (!heights.has(page)) heights.set(page, now)
  // Most tests have a mouse.
  await page.evaluate(() => {
    const native = window.matchMedia.bind(window)
    window.matchMedia = (query) => (query === '(pointer: coarse)' ? { matches: true } : native(query))
  })
  // Closing it takes the focus away, as "Done" does on an iPhone.
  await page.evaluate((open) => open ? document.activeElement.dispatchEvent(new FocusEvent('focusin', { bubbles: true })) : document.activeElement.blur(), height > 0)
  await page.setViewportSize({ width, height: heights.get(page) - height })
  await page.waitForFunction((height) => innerHeight === height, heights.get(page) - height)
  await page.evaluate(() => new Promise(requestAnimationFrame))
}

/** Suggestions load when an editor is first focused, but not in the first second. */
export const completing = (area) => area.evaluate((a) => new Promise((done) => {
  const check = () => (a.hasAttribute('aria-autocomplete') ? done() : setTimeout(check, 20))
  check()
}))
/** Fills an editor, with the caret where | is, and types. */
export const write = async (page, name, start, text) => {
  const area = editor(page, name)
  await area.focus()
  await completing(area)
  await area.fill(start.replace('|', ''))
  await area.evaluate((a, i) => a.setSelectionRange(i, i), start.indexOf('|'))
  await page.keyboard.type(text)
  return area
}
