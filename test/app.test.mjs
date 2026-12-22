// Runs the built app in Chromium, once per UI: `npm test` builds both first.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { after, before, describe, test } from 'node:test'
import { chromium } from 'playwright'
import { serve } from '../bench/lib/serve.mjs'

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
let browser
before(async () => { browser = await chromium.launch() })
after(() => browser.close())

for (const ui of (process.env.TEST_UI ?? 'solid,svelte').split(',')) describe(ui, { concurrency: 4 }, () => {
  let srv
  before(async () => { srv = await serve(`dist/${ui}`) })
  after(() => srv.close())

  const editor = (page, name) => page.getByRole('textbox', { name: `${name} code` })
  const result = (page) => page.frameLocator('iframe:not([inert])')
  const saved = (page) => page.getByText('Saved in link').waitFor()

  /** Opens a page, runs the test, and fails on any uncaught error in it. */
  const scenario = (name, fn, { path = '/', ...options } = {}) => test(name, { timeout: 30_000 }, async () => {
    const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], ...options })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => { if (!e.stack?.includes('srcdoc')) errors.push(e.message) }) // errors of the pen are fine
    await page.addInitScript(() => {
      window.spoken = []
      Document.prototype.ariaNotify = (m) => window.spoken.push(m)
    })
    try {
      await page.goto(srv.url + path)
      await result(page).locator('body').waitFor()
      await fn(page, context)
      assert.deepEqual(errors, [])
    } finally {
      await context.close()
    }
  })

  scenario('edits show in the result and survive a reload', async (page) => {
    await editor(page, 'HTML').fill('<p id="x">Grüße 👋</p>')
    await editor(page, 'JS').fill('document.querySelector("#x").append(" </script> ok")')
    await page.getByLabel('Pen title').fill('My pen')
    await result(page).getByText('Grüße 👋 </script> ok').waitFor()
    await saved(page)
    await page.reload()
    await result(page).getByText('Grüße 👋 </script> ok').waitFor()
    assert.equal(await page.title(), 'My pen · dotfivepen')
    // The other form of the parameter works too.
    await page.goto(page.url().replace('/#', '/?'))
    await result(page).getByText('Grüße 👋 </script> ok').waitFor()
  })

  scenario('a CSS edit restyles in place and keeps the state of the pen', async (page) => {
    await result(page).getByRole('button').click()
    await editor(page, 'CSS').fill('button { color: rgb(1, 2, 3) }')
    const button = result(page).getByRole('button', { name: 'Clicked 1 times' })
    await page.waitForFunction(() => performance.getEntriesByName('css-painted').length)
    assert.equal(await button.evaluate((b) => getComputedStyle(b).color), 'rgb(1, 2, 3)')
  })

  scenario('opening another pen link in the same tab loads it', async (page) => {
    const starter = page.url()
    await editor(page, 'HTML').fill('<p>first</p>')
    await saved(page)
    const link = page.url()
    await page.goto(starter)
    await editor(page, 'HTML').fill('<p>second</p>')
    await saved(page)
    await page.evaluate((l) => { location.hash = new URL(l).hash }, link)
    await result(page).getByText('first').waitFor()
  })

  scenario('a damaged link says so and opens a new pen', async (page) => {
    await page.getByText('This link is damaged').waitFor()
    assert.equal((await page.evaluate(() => window.spoken)).length, 1)
  }, { path: '/#pen=1garbage' })

  scenario('a pen cannot reach the app', async (page) => {
    await editor(page, 'JS').fill('let r; try { r = parent.document.title } catch (e) { r = e.name } document.body.textContent = r + " " + origin')
    await result(page).getByText('SecurityError null').waitFor()
  })

  scenario('an endless loop is stopped, reported, and can be fixed', async (page) => {
    await editor(page, 'JS').fill('document.body.append("before"); while (true) {}')
    await page.getByText('Stopped a loop').waitFor()
    assert.ok((await page.evaluate(() => window.spoken)).includes('Stopped a loop that ran too long'))
    await editor(page, 'JS').fill('let s = 0; for (const n of [1, 2]) for (let i = 0; i < 100; i++) s += n; document.body.append("sum " + s)')
    await result(page).getByText('sum 300').waitFor()
  })

  scenario('a pen that focuses itself does not steal focus from the editor', async (page) => {
    await editor(page, 'HTML').fill('<input autofocus id="i"><p>done</p>')
    await editor(page, 'JS').fill('i.focus()')
    await result(page).getByText('done').waitFor()
    await page.waitForTimeout(300)
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'JS code')
  })

  scenario('a huge pane renders only the lines in view', async (page) => {
    const js = editor(page, 'JS')
    await js.focus()
    // Not fill(): Chrome's scripted typing takes seconds here, unlike a paste.
    await js.evaluate((a) => {
      a.setRangeText(Array.from({ length: 5000 }, (_, i) => `var line${i + 1} = ${i}`).join('\n'), 0, a.value.length)
      a.dispatchEvent(new InputEvent('input'))
    })
    const lines = page.locator('.editor').nth(2).locator('.code-lines > div')
    assert.ok(await lines.count() < 80)
    await js.press('ControlOrMeta+End')
    await lines.getByText('line5000').waitFor()
    const [text, caret] = await js.evaluate((a) => {
      const pane = a.parentElement.getBoundingClientRect()
      const last = a.parentElement.querySelector('.code-lines').lastElementChild.getBoundingClientRect()
      return [last.bottom <= pane.bottom + 1 && last.top >= pane.top, Math.round(last.bottom - a.getBoundingClientRect().bottom)]
    })
    assert.ok(text, 'the last line is in view')
    assert.equal(caret, 0, 'the painted lines sit exactly on the textarea')
  })

  scenario('works by keyboard alone', async (page) => {
    const focused = () => page.evaluate(() => {
      const e = document.activeElement
      return e.ariaLabel || e.textContent
    })
    const js = editor(page, 'JS')
    await js.fill('')
    await page.keyboard.press('Tab')
    assert.equal(await js.inputValue(), '  ', 'Tab indents')
    assert.ok(await page.locator('#js-hint').isVisible(), 'the way out is shown')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Shift+Tab')
    assert.equal(await focused(), 'JS', 'the heading that collapses the pane')
    await page.keyboard.press('Shift+Tab')
    assert.equal(await focused(), 'Resize CSS')
    await page.keyboard.press('Shift+Tab')
    assert.equal(await focused(), 'CSS code')
    await page.keyboard.press('Tab')
    assert.equal(await focused(), 'CSS code', 'Escape lasts for one move only')
    await js.press('Escape')
    await page.keyboard.press('Tab')
    assert.equal(await focused(), 'Resize editors')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'IFRAME')
  })

  const box = (page, name) => page.getByRole('region', { name, exact: true }).boundingBox()

  scenario('editors are on the left, the result on the right', async (page) => {
    const [html, css, js, res] = await Promise.all(['HTML', 'CSS', 'JS', 'Result'].map((n) => box(page, n)))
    assert.ok(html.y < css.y && css.y < js.y && html.x === js.x && res.x > html.x + html.width - 1 && res.y === html.y)
    assert.ok(Math.abs(html.height - js.height) < 2)
  })

  scenario('panes resize by mouse and keyboard, and stay that way', async (page) => {
    const divider = page.getByRole('separator', { name: 'Resize editors' })
    const at = await divider.boundingBox()
    await page.mouse.move(at.x + 4, 300)
    await page.mouse.down()
    await page.mouse.move(at.x + 200, 300, { steps: 5 }) // Over the iframe.
    await page.mouse.up()
    const width = (await box(page, 'HTML')).width
    assert.ok(Math.abs(width - (at.x + 200)) < 3, `${width}`)
    await page.mouse.move(at.x - 200, 300)
    assert.equal((await box(page, 'HTML')).width, width, 'the drag has ended')

    const row = page.getByRole('separator', { name: 'Resize HTML' })
    assert.equal(await row.getAttribute('aria-valuenow'), '50')
    await row.press('ArrowDown')
    assert.equal(await row.getAttribute('aria-valuenow'), '55')
    await row.press('Home')
    assert.equal(await row.getAttribute('aria-valuenow'), '10')
    assert.ok((await box(page, 'HTML')).height < (await box(page, 'CSS')).height / 5)
    await page.reload()
    assert.equal(await row.getAttribute('aria-valuenow'), '10')
    assert.equal((await box(page, 'HTML')).width, width)
  })

  scenario('panes collapse and make room', async (page) => {
    const before = await box(page, 'JS')
    const css = page.getByRole('button', { name: 'CSS', exact: true })
    await css.press('Enter')
    assert.equal(await css.getAttribute('aria-expanded'), 'false')
    assert.equal(await editor(page, 'CSS').count(), 0, 'a collapsed editor is not reachable')
    assert.ok((await box(page, 'JS')).height > before.height * 1.3)
    // The separator still works, on the open panes around the collapsed one.
    await page.getByRole('separator', { name: 'Resize HTML' }).press('End')
    assert.ok((await box(page, 'HTML')).height > (await box(page, 'JS')).height * 5)
    await page.getByRole('button', { name: 'Result' }).click()
    assert.ok((await box(page, 'HTML')).width > 1200)
    assert.equal(await page.getByRole('separator', { name: 'Resize editors' }).count(), 0)
    // Edits made meanwhile show when it opens again.
    await editor(page, 'HTML').fill('<p>while closed</p>')
    await page.getByRole('button', { name: 'Result' }).click()
    await result(page).getByText('while closed').waitFor()
  })

  scenario('undo works per editor', async (page) => {
    const js = editor(page, 'JS')
    await js.fill('one')
    await page.keyboard.type(' two')
    await page.keyboard.press('ControlOrMeta+z')
    assert.equal(await js.inputValue(), 'one ')
    await editor(page, 'CSS').press('ControlOrMeta+z')
    await js.press('ControlOrMeta+z')
    assert.equal(await js.inputValue(), 'one')
    await js.press('ControlOrMeta+Shift+z')
    await js.press('ControlOrMeta+Shift+z')
    assert.equal(await js.inputValue(), 'one two')
  })

  scenario('announces what was asked for, and nothing else', async (page) => {
    await editor(page, 'HTML').fill('<b>x</b>')
    await saved(page)
    assert.deepEqual(await page.evaluate(() => window.spoken), [])
    await page.getByRole('button', { name: 'Copy link' }).click()
    await page.getByText('Link copied').waitFor()
    assert.deepEqual(await page.evaluate(() => window.spoken), ['Link copied'])
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), page.url())
  })

  for (const colorScheme of ['light', 'dark']) for (const width of [1280, 320]) {
    scenario(`no axe violations (${colorScheme}, ${width}px)`, async (page) => {
      await editor(page, 'CSS').focus()
      await page.evaluate(axe)
      // The pen itself is the author's responsibility.
      const { violations } = await page.evaluate(() => axe.run({ exclude: ['iframe'] }, { iframes: false }))
      assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target + ' ' + n.any[0]?.message)}`), [])
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling')
    }, { colorScheme, viewport: { width, height: 700 } })
  }
})
