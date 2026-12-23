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
  before(async () => { srv = await serve(`builds/${ui}`) })
  after(() => srv.close())

  const editor = (page, name) => page.getByRole('textbox', { name: `${name} code` })
  const result = (page) => page.frameLocator('iframe:not([inert])')
  const saved = (page) => page.getByText('Saved in link').waitFor()

  /** Tests run side by side but share the system's clipboard. Only the test that reads it may write to it. */
  const leaveClipboard = (page) => page.evaluate(() => { navigator.clipboard.writeText = async () => {} })

  /** Opens a page, runs the test, and fails on any uncaught error in it. */
  const scenario = (name, fn, { path = '/', ...options } = {}) => test(name, { timeout: 30_000 }, async () => {
    const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], ...options })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => { if (!e.stack?.includes('srcdoc')) errors.push(e.message) }) // errors of the dot are fine
    await page.addInitScript(() => {
      window.spoken = []
      Document.prototype.ariaNotify = (m) => window.spoken.push(m)
    })
    try {
      await page.goto(srv.url + path)
      await result(page).locator('body').waitFor({ state: 'attached' }) // Empty, so not visible.
      await fn(page, context)
      assert.deepEqual(errors, [])
    } finally {
      await context.close()
    }
  })

  scenario('edits show in the result and survive a reload', async (page) => {
    await editor(page, 'HTML').fill('<p id="x">Grüße 👋</p>')
    await editor(page, 'JS').fill('document.querySelector("#x").append(" </script> ok")')
    await page.getByLabel('Dot title').fill('My dot')
    await result(page).getByText('Grüße 👋 </script> ok').waitFor()
    await saved(page)
    await page.reload()
    await result(page).getByText('Grüße 👋 </script> ok').waitFor()
    assert.equal(await page.title(), 'My dot · dotfivepen')
    // The other form of the parameter works too.
    await page.goto(page.url().replace('/#', '/?'))
    await result(page).getByText('Grüße 👋 </script> ok').waitFor()
  })

  scenario('a CSS edit restyles in place and keeps the state of the dot', async (page) => {
    await editor(page, 'HTML').fill('<button>Clicked 0 times</button>')
    await editor(page, 'JS').fill('let n = 0; document.querySelector("button").onclick = (e) => { e.target.textContent = `Clicked ${++n} times` }')
    await saved(page)
    await result(page).getByRole('button').click()
    await editor(page, 'CSS').fill('button { color: rgb(1, 2, 3) }')
    const button = result(page).getByRole('button', { name: 'Clicked 1 times' })
    await page.waitForFunction(() => performance.getEntriesByName('patch-painted').length)
    assert.equal(await button.evaluate((b) => getComputedStyle(b).color), 'rgb(1, 2, 3)')
  })

  scenario('an HTML edit shows at once and keeps the state of the dot', async (page) => {
    const html = editor(page, 'HTML')
    await html.fill('<h1>One</h1>\n<details><summary>More</summary>text</details>')
    await result(page).getByText('One').waitFor()
    await result(page).locator('summary').click()
    await html.fill('<h1 class="big">Two</h1>\n<details><summary>More</summary>text</details>')
    await result(page).locator('h1.big').getByText('Two').waitFor()
    await page.waitForTimeout(400)
    assert.equal(await result(page).locator('details').evaluate((d) => d.open), true, 'nothing to run, so no reload')
  })

  scenario('an HTML edit leaves alone what the script made, then runs it again', async (page) => {
    const html = editor(page, 'HTML')
    await html.fill('<h1>One</h1><div id="app"></div>')
    await editor(page, 'JS').fill('app.append("made by script")')
    await result(page).getByText('made by script').waitFor()
    await page.waitForTimeout(700)
    const [text, app] = await page.evaluate(async () => {
      const area = document.querySelector('#html textarea')
      const frame = document.querySelector('iframe:not([inert])')
      performance.clearMarks()
      area.value = area.value.replace('One', 'Two')
      area.dispatchEvent(new InputEvent('input'))
      while (!performance.getEntriesByName('patch-painted').length) await new Promise(requestAnimationFrame)
      return [frame.isConnected, performance.getEntriesByName('preview-painted').length]
    })
    assert.deepEqual([text, app], [true, 0], 'shown before the reload')
    await page.waitForFunction(() => performance.getEntriesByName('preview-painted').length)
    assert.equal(await result(page).locator('body').innerText(), 'Two\nmade by script')
    // A script that takes the page apart: patching cannot work, reloading does.
    await editor(page, 'JS').fill('document.body.replaceChildren("all gone")')
    await result(page).getByText('all gone').waitFor()
    await html.fill('<h1>Three</h1>')
    await editor(page, 'JS').fill('')
    await result(page).getByText('Three').waitFor()
  })

  scenario('half-typed JS keeps the last result for a moment', async (page) => {
    const js = editor(page, 'JS')
    await js.fill('document.body.append("works")')
    await result(page).getByText('works').waitFor()
    await page.waitForTimeout(400)
    await js.fill('document.body.append("works"')
    await page.waitForTimeout(300)
    assert.equal(await result(page).locator('body').innerText(), 'works')
    await js.fill('document.body.append("works again")')
    await result(page).getByText('works again').waitFor()
    await js.fill('document.body.append(')
    await page.waitForTimeout(900)
    assert.equal(await result(page).locator('body').innerText(), '', 'but not for long')
  })

  scenario('opening another dot link in the same tab loads it', async (page) => {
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

  scenario('a link with ?dot= opens too', async (page) => {
    await editor(page, 'HTML').fill('<p>query</p>')
    await saved(page)
    await page.goto(page.url().replace('#', '?'))
    await result(page).getByText('query').waitFor()
  })

  scenario('a damaged link says so and opens a new dot', async (page) => {
    await page.getByText('This link is damaged').waitFor()
    assert.equal((await page.evaluate(() => window.spoken)).length, 1)
  }, { path: '/#dot=1garbage' })

  scenario('a dot that does not fit in a link says so', async (page) => {
    const before = page.url()
    await editor(page, 'CSS').evaluate((a) => {
      // Random, so that it does not compress.
      const noise = Array.from({ length: 40 }, () => crypto.getRandomValues(new Uint8Array(30_000)).toBase64()).join('')
      a.setRangeText(`/*${noise}*/`, 0, a.value.length)
      a.dispatchEvent(new InputEvent('input'))
    })
    await page.getByText('Not saved: this dot is too large').waitFor()
    assert.equal(page.url(), before)
  })

  scenario('a dot cannot reach the app', async (page) => {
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

  scenario('a dot that focuses itself does not steal focus from the editor', async (page) => {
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

  scenario('skip links lead to the four panes', async (page) => {
    await editor(page, 'HTML').fill('<p>x</p>')
    await saved(page)
    const url = page.url()
    await press(page, 'CSS') // Collapses it.
    for (const [i, name] of ['HTML', 'CSS', 'JS', 'Result'].entries()) {
      await page.reload()
      await editor(page, 'HTML').waitFor()
      await result(page).getByText('x').waitFor()
      for (let n = 0; n <= i; n++) await page.keyboard.press('Tab')
      const link = page.getByRole('button', { name: `Skip to ${name}` })
      assert.ok(await link.evaluate((e) => e === document.activeElement && e.checkVisibility()))
      await page.keyboard.press('Enter')
      await settled(page)
      assert.equal(await page.evaluate(() => document.activeElement.ariaLabel ?? document.activeElement.title), name === 'Result' ? name : `${name} code`)
    }
    assert.equal(page.url(), url, 'the dot stays in the address')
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
    assert.match(await editor(page, 'JS').evaluate((e) => document.getElementById(e.getAttribute('aria-describedby')).textContent), /Escape, then Tab/, 'the way out is read out')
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

  scenario('a new dot is empty, with a random name that is kept in its link', async (page) => {
    const name = () => page.getByLabel('Dot title').inputValue()
    const first = await name()
    for (const pane of ['HTML', 'CSS', 'JS']) assert.equal(await editor(page, pane).inputValue(), '')
    assert.match(first, /^[A-Z][a-z]+ [a-z]+$/)
    await editor(page, 'HTML').fill('x')
    await saved(page)
    await page.reload()
    assert.equal(await name(), first)
  })

  scenario('focus stays in the result when it is replaced', async (page) => {
    await editor(page, 'HTML').fill('<p>new</p>')
    await page.locator('iframe:not([inert])').focus()
    await result(page).getByText('new').waitFor()
    assert.equal(await page.evaluate(() => document.activeElement.matches('iframe:not([inert])')), true)
  })

  /** Collapsing panes and switching the theme apply in a view transition. */
  const settled = (page) => page.evaluate(() => document.activeViewTransition?.finished.then(() => {}))
  const press = async (page, name) => {
    await page.getByRole('button', { name, exact: true }).click()
    await settled(page)
  }
  /** An item in the menu of a split button. */
  const choose = async (page, menu, name) => {
    await press(page, `More ways to ${menu}`)
    await press(page, name)
  }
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
    await settled(page)
    assert.equal(await css.getAttribute('aria-expanded'), 'false')
    assert.equal(await editor(page, 'CSS').count(), 0, 'a collapsed editor is not reachable')
    assert.ok((await box(page, 'JS')).height > before.height * 1.3)
    // The separator still works, on the open panes around the collapsed one.
    await page.getByRole('separator', { name: 'Resize HTML' }).press('End')
    assert.ok((await box(page, 'HTML')).height > (await box(page, 'JS')).height * 5)
    await press(page, 'Result')
    assert.ok((await box(page, 'HTML')).width > 1200)
    assert.equal(await page.getByRole('separator', { name: 'Resize editors' }).count(), 0)
    // Edits made meanwhile show when it opens again.
    await editor(page, 'HTML').fill('<p>while closed</p>')
    await press(page, 'Result')
    await result(page).getByText('while closed').waitFor()
  })


  scenario('undo covers the whole dot, by key and by button', async (page) => {
    const [css, js] = [editor(page, 'CSS'), editor(page, 'JS')]
    const enabled = (name) => page.getByRole('button', { name, exact: true }).getAttribute('aria-disabled').then((d) => d === 'false')
    assert.deepEqual([await enabled('Undo'), await enabled('Redo')], [false, false])
    await js.fill('//one')
    await page.keyboard.type(' two')
    await css.fill('p {}')
    await page.keyboard.press('ControlOrMeta+z')
    assert.equal(await css.inputValue(), '')
    await page.keyboard.press('ControlOrMeta+z')
    assert.equal(await js.inputValue(), '//one ', 'the last change was in the other editor')
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'JS code', 'and the focus follows it')
    assert.equal((await page.evaluate(() => window.spoken)).at(-1), 'Undone in JS')
    await press(page, 'Undo')
    assert.equal(await js.inputValue(), '//one')
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'JS code', 'a click leaves the caret in the editor')
    await page.getByRole('button', { name: 'Undo' }).focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    assert.equal(await js.inputValue(), '')
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'Undo', 'the button keeps the focus at the last step')
    assert.deepEqual([await enabled('Undo'), await enabled('Redo')], [false, true])
    for (let i = 0; i < 4; i++) await press(page, 'Redo')
    assert.deepEqual([await js.inputValue(), await css.inputValue()], ['//one two', 'p {}'])
  })

  const drawer = (page) => page.getByRole('dialog', { name: 'Recent dots' })
  const openDrawer = async (page) => {
    await page.getByRole('button', { name: 'dotfivepen, recent dots' }).click()
    await drawer(page).waitFor()
    return drawer(page)
  }
  const makeDot = async (page, title, html) => {
    await page.getByLabel('Dot title').fill(title)
    await editor(page, 'HTML').fill(html)
    await saved(page)
  }
  const reopened = (page, title) => page.waitForFunction((t) => document.querySelector('.title input')?.value === t, title)

  scenario('the drawer lists edited dots and switches between them, each with its own undo', async (page) => {
    await (await openDrawer(page)).getByText('Dots you edit show up here').waitFor()
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(() => document.activeElement.className), 'logo', 'the focus returns')
    await makeDot(page, 'First', '<p>1</p>')
    await editor(page, 'HTML').fill('<p>1b</p>') // Not saved yet when leaving.
    await page.getByRole('link', { name: 'New dot' }).click()
    await page.waitForFunction(() => !location.hash)
    await makeDot(page, 'Second', '<p>2</p>')
    const list = await openDrawer(page)
    const items = list.getByRole('listitem')
    assert.deepEqual((await items.allInnerTexts()).map((s) => s.split(/\s+/).join(' ')), ['Second just now', 'First just now'])
    assert.equal(await items.first().getByRole('button').getAttribute('aria-current'), 'page')
    await page.evaluate(axe)
    const { violations } = await page.evaluate(() => axe.run('dialog'))
    assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html)}`), [])
    // Switching at once must not lose the last edit.
    await page.keyboard.press('Escape')
    await editor(page, 'HTML').fill('<p>2b</p>')
    await openDrawer(page)
    await items.filter({ hasText: 'First' }).getByRole('button').click()
    await reopened(page, 'First')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>1b</p>')
    await press(page, 'Undo')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>1</p>')
    await page.waitForTimeout(500)
    await page.goBack()
    await reopened(page, 'Second')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2b</p>')
    await press(page, 'Undo')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2</p>')
    await openDrawer(page)
    assert.equal(await items.count(), 2)
    await page.mouse.click(900, 300)
    await drawer(page).waitFor({ state: 'hidden' }) // A click beside it closes it.
  })

  const palette = (page) => page.getByRole('dialog', { name: 'Command palette' })
  const openPalette = async (page, query = '') => {
    await page.keyboard.press('Control+k')
    await palette(page).waitFor()
    await page.keyboard.type(query)
  }
  const found = (page) => palette(page).getByRole('option').locator('.name').allInnerTexts()
  const selected = (page) => palette(page).getByRole('combobox').evaluate((i) => document.getElementById(i.getAttribute('aria-activedescendant'))?.querySelector('.name').textContent)

  scenario('the command palette finds dots and commands', async (page, context) => {
    await makeDot(page, 'Brave <b>otter</b>', '<p>1</p>')
    await page.getByRole('link', { name: 'New dot' }).click()
    await page.waitForFunction(() => !location.hash)
    await makeDot(page, 'Fern fork', '<p>2</p>')
    await editor(page, 'CSS').focus()
    await openPalette(page)
    assert.deepEqual((await found(page)).slice(0, 2), ['Brave <b>otter</b>', 'New dot'], 'other dots first, without this one')
    await page.evaluate(axe)
    const check = async () => {
      const { violations } = await page.evaluate(() => axe.run('dialog[open]'))
      assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html)}`), [])
    }
    await palette(page).evaluate((d) => Promise.all(d.getAnimations().map((a) => a.finished)).then(() => {}))
    await check()
    await page.keyboard.press('ArrowUp')
    assert.equal(await selected(page), 'See dotfivepen on GitHub', 'wraps around')
    await page.keyboard.type('fork')
    assert.deepEqual(await found(page), ['Fork this dot', 'Fern fork'], 'the better match first')
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('>otter')
    assert.deepEqual(await found(page), [])
    await palette(page).getByText('Nothing matches').waitFor()
    await check()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
    await palette(page).waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'CSS code', 'the focus returns')
    assert.equal(await editor(page, 'CSS').inputValue(), '')

    await openPalette(page, 'ott bra')
    const [other] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('Control+Enter')])
    await reopened(other, 'Brave <b>otter</b>')
    await editor(page, 'HTML').fill('<p>2b</p>') // Not saved yet when leaving.
    await openPalette(page, 'otter')
    await page.keyboard.press('Enter')
    await reopened(page, 'Brave <b>otter</b>')
    await page.goBack()
    await reopened(page, 'Fern fork')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2b</p>')
  })

  scenario('the command palette finds dots by their code', async (page) => {
    await makeDot(page, 'First', '<p>\n  <b title="<i>">Needle</b> in hay\n</p>')
    await page.getByRole('link', { name: 'New dot' }).click()
    await page.waitForFunction(() => !location.hash)
    await makeDot(page, 'Needles', '<p>2</p>')
    await openPalette(page, 'needle')
    const snippet = palette(page).locator('.snippet')
    await snippet.waitFor()
    assert.equal(await snippet.innerText(), 'HTML: <b title="<i>">Needle</b> in hay')
    assert.deepEqual(await found(page), ['Needles', 'First'], 'titles first')
    assert.equal(await selected(page), 'Needles')
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('>needle')
    await palette(page).getByText('Nothing matches').waitFor()
    await page.keyboard.press('Escape')
    // An edited dot is unpacked again.
    await editor(page, 'CSS').fill('p { color: thistle }')
    await page.waitForTimeout(500)
    await openPalette(page, 'needles thistle')
    await palette(page).getByText('CSS: p { color: thistle }').waitFor()
  })

  scenario('the command palette stays as it was left for 90 seconds', async (page) => {
    await makeDot(page, 'Pine one', '<p>1</p>')
    await page.getByRole('link', { name: 'New dot' }).click()
    await page.waitForFunction(() => !location.hash)
    await makeDot(page, 'Pine two', '<p>2</p>')
    const query = () => palette(page).getByRole('combobox').inputValue()
    const later = (ms) => page.evaluate((ms) => { const now = Date.now; Date.now = () => now() + ms }, ms)
    /** The close event, which starts the clock, comes a moment after Escape. */
    const leave = async () => {
      await page.evaluate(() => sessionStorage.removeItem('palette'))
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => sessionStorage.palette)
    }
    await openPalette(page, 'pine')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await reopened(page, 'Pine one')
    await openPalette(page)
    assert.deepEqual([await query(), await selected(page)], ['pine', 'Pine one'], 'also after opening a dot')
    await leave()
    await later(80_000)
    await openPalette(page)
    assert.deepEqual([await query(), await selected(page)], ['pine', 'Pine one'])
    await page.keyboard.type('>th')
    assert.equal(await query(), '>th', 'typing starts over')
    await leave()
    await later(91_000)
    await openPalette(page)
    assert.deepEqual([await query(), await selected(page)], ['', 'Pine two'])
  })

  scenario('what is typed while the command palette loads goes into it', async (page) => {
    await page.route('**/palette-*.js', async (route) => {
      await new Promise((done) => setTimeout(done, 500))
      await route.continue()
    })
    await page.reload()
    const html = editor(page, 'HTML')
    await html.focus()
    await page.keyboard.press('Control+k')
    await page.keyboard.type('>fork')
    await palette(page).waitFor()
    assert.equal(await palette(page).getByRole('combobox').inputValue(), '>fork')
    assert.equal(await html.inputValue(), '')
  })

  scenario('the command palette runs every command', async (page) => {
    const focused = () => page.evaluate(() => document.activeElement.ariaLabel ?? document.activeElement.title)
    const run = async (query) => {
      await openPalette(page, `>${query}`)
      await page.keyboard.press('Enter')
      await palette(page).waitFor({ state: 'hidden' })
      await settled(page)
    }
    await openPalette(page, '>do')
    assert.ok(!(await found(page)).some((n) => /^(Undo|Redo)$/.test(n)), 'nothing to undo yet')
    await page.keyboard.press('Control+k')
    await palette(page).waitFor({ state: 'hidden' })
    await makeDot(page, 'Tree', '<p>1</p>')
    await run('undo')
    assert.equal(await editor(page, 'HTML').inputValue(), '')
    await run('redo')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>1</p>')
    await run('collapse css')
    assert.equal(await editor(page, 'CSS').count(), 0)
    await run('go to css')
    assert.equal(await focused(), 'CSS code', 'opens a collapsed pane')
    await run('go to result')
    assert.equal(await focused(), 'Result')
    await page.getByRole('button', { name: 'Search and commands' }).click()
    await page.keyboard.type('dark')
    await palette(page).getByRole('option', { name: 'Theme: dark' }).click()
    await page.getByText('Theme: dark').first().waitFor()
    await settled(page)
    await leaveClipboard(page)
    assert.equal(await (await openDrawer(page)).getByLabel('Theme').inputValue(), 'dark', 'the select in the drawer follows')
    await page.getByLabel('Theme').selectOption('light')
    await settled(page)
    await page.keyboard.press('Escape')
    await run('theme: system')
    assert.equal(await (await openDrawer(page)).getByLabel('Theme').inputValue(), 'system', 'also after choosing there')
    await page.keyboard.press('Escape')
    await run('markdown')
    await page.getByText('Copied as Markdown').waitFor()
    const events = [page.waitForEvent('download'), page.waitForEvent('filechooser')]
    await run('save')
    assert.equal((await events[0]).suggestedFilename(), 'Tree.html')
    await run('load')
    await events[1]
    await run('copy link')
    await page.getByText('Link copied').waitFor()
    await run('rename')
    await page.keyboard.type('Oak')
    assert.equal(await page.getByLabel('Dot title').inputValue(), 'Oak')
    await run('fork')
    await page.getByText('Forked: this is now Oak (fork)').waitFor()
    await run('recent')
    await drawer(page).waitFor()
    await run('new')
    await page.waitForFunction(() => !location.hash)
  })

  scenario('switching while a save is under way keeps the last edit', async (page) => {
    await makeDot(page, 'A', '<p>a</p>')
    await page.getByRole('link', { name: 'New dot' }).click()
    await page.waitForFunction(() => !location.hash)
    await makeDot(page, 'B', '<p>b</p>')
    await openDrawer(page)
    // Around the moment the autosave starts.
    for (const wait of [280, 298, 300, 302, 306, 320]) {
      const text = `<p>${wait}</p>`
      await page.evaluate(([text, wait]) => {
        const area = document.querySelector('#html textarea')
        area.value = text
        area.dispatchEvent(new InputEvent('input'))
        setTimeout(() => document.querySelector('.drawer li button:not([aria-current])').click(), wait)
      }, [text, wait])
      await page.waitForFunction((t) => (document.querySelector('#html textarea')?.value ?? t) !== t, text)
      const kept = await page.evaluate(() => Promise.all(Object.keys(localStorage).filter((k) => k.startsWith('dot:')).map(async (k) => {
        const bytes = Uint8Array.fromBase64(localStorage[k].slice(1), { alphabet: 'base64url' })
        return (await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).json())[1]
      })))
      assert.ok(kept.includes(text), `${wait} ms: ${kept}`)
      await openDrawer(page)
    }
  })

  // Written by released versions. Never change these samples: people's browsers hold data like this.
  for (const [version, stored] of Object.entries({
    'the first version, with pens': {
      pens: '[{"id":"6a6edc15","title":"Kept","time":1797986380445,"size":36}]',
      'pen:6a6edc15': '1i1byTi0oUdJRsimwKynPt9EvsFPSUQKhWAA',
      'undo:6a6edc15': '[711269610,[["html",0,"","<p>one</p>"],["html",3,"one","two"]],[]]',
    },
    'the second version': {
      dots: '[{"id":"6a6edc15","title":"Kept","time":1797986380445,"size":36}]',
      'dot:6a6edc15': '1i1byTi0oUdJRsimwKynPt9EvsFPSUQKhWAA',
      'undo:6a6edc15': '[711269610,[["html",0,"","<p>one</p>"],["html",3,"one","two"]],[]]',
    },
  })) scenario(`dots saved by ${version} are still there`, async (page) => {
    await makeDot(page, 'Newer', '<p>new</p>')
    await page.evaluate((stored) => {
      const dots = JSON.parse(localStorage.dots)
      Object.assign(localStorage, stored)
      if (stored.dots) localStorage.dots = JSON.stringify([...JSON.parse(stored.dots), ...dots])
    }, stored)
    await page.reload()
    const items = (await openDrawer(page)).getByRole('listitem')
    assert.deepEqual((await items.allInnerTexts()).map((s) => s.split('\n')[0]).sort(), ['Kept', 'Newer'])
    await items.getByText('Kept').click()
    await reopened(page, 'Kept')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>two</p>')
    await press(page, 'Undo')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>one</p>')
  })

  scenario('the drawer switches between the system, light and dark theme', async (page) => {
    const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    const [LIGHT, DARK] = ['rgb(248, 249, 251)', 'rgb(10, 12, 17)']
    const theme = page.getByLabel('Theme')
    const choose = async (name) => {
      await theme.click()
      await theme.getByRole('option', { name }).click()
      await settled(page)
    }
    await page.emulateMedia({ colorScheme: 'dark' })
    assert.equal(await background(), DARK, 'follows the system')
    await openDrawer(page)
    assert.equal(await theme.inputValue(), 'system')
    await choose('Light')
    assert.equal(await background(), LIGHT)
    await page.reload()
    await openDrawer(page)
    assert.equal(await theme.inputValue(), 'light')
    assert.equal(await background(), LIGHT, 'is remembered')
    await page.emulateMedia({ colorScheme: 'light' })
    // By keyboard.
    await theme.press('Enter')
    const [list, select] = [await theme.getByRole('option', { name: 'Dark' }).boundingBox(), await theme.boundingBox()]
    assert.ok(Math.abs(list.y + list.height - select.y) < 20, 'the list opens next to it')
    await page.evaluate(axe)
    const { violations } = await page.evaluate(() => axe.run({ exclude: ['iframe'] }, { iframes: false }))
    assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html)}`), [])
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await settled(page)
    assert.equal(await background(), DARK)
    await theme.press('Enter')
    await page.keyboard.press('Escape')
    assert.ok(await drawer(page).isVisible(), 'Escape closes the list only')
    await choose('System')
    assert.equal(await background(), LIGHT)
    assert.equal(await page.evaluate(() => localStorage.theme), undefined)
  })

  scenario('nothing moves for people who prefer that', async (page) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const expanded = await page.getByRole('button', { name: 'CSS', exact: true }).evaluate((b) => (b.click(), [b.ariaExpanded, document.activeViewTransition]))
    assert.deepEqual(expanded, ['false', null])
  })

  scenario('the drawer says what this is', async (page) => {
    const drawer = await openDrawer(page)
    await drawer.getByText('dotfivepen is a research prototype.').waitFor()
    assert.equal(await drawer.getByRole('link', { name: 'GitHub' }).getAttribute('href'), 'https://github.com/fgeierst/dotfivepen')
  })

  scenario('a fork is a copy of its own, with the undo steps so far', async (page) => {
    await makeDot(page, 'Tree', '<p>1</p>')
    await editor(page, 'HTML').fill('<p>2</p>') // Not saved yet when forking.
    await choose(page, 'start', 'Fork')
    await page.getByText('Forked: this is now Tree (fork)').waitFor()
    assert.equal(await page.getByLabel('Dot title').inputValue(), 'Tree (fork)')
    await press(page, 'Undo')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>1</p>')
    await editor(page, 'HTML').fill('<p>branch</p>')
    await saved(page)
    await choose(page, 'start', 'Fork')
    await page.getByText('Forked: this is now Tree (fork 2)').waitFor()
    const items = (await openDrawer(page)).getByRole('listitem')
    assert.deepEqual((await items.allInnerTexts()).map((s) => s.split('\n')[0]), ['Tree (fork 2)', 'Tree (fork)', 'Tree'])
    await page.keyboard.press('Escape')
    await page.goBack()
    await reopened(page, 'Tree (fork)')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>branch</p>')
    await page.goBack()
    await reopened(page, 'Tree')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2</p>')
    await press(page, 'Undo')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>1</p>')
  })

  scenario('a dot opened from its link again is the same recent dot', async (page, context) => {
    await makeDot(page, 'Linked', '<p>x</p>')
    await page.reload()
    await reopened(page, 'Linked')
    const other = await context.newPage()
    await other.goto(page.url())
    await editor(other, 'HTML').fill('<p>y</p>')
    await saved(other)
    assert.equal(await (await openDrawer(other)).getByRole('listitem').count(), 1)
  })

  scenario('works when storage is full or blocked', async (page) => {
    // Room for two of these dots, not three.
    for (const title of ['One', 'Two', 'Three']) {
      await page.goto(srv.url)
      await reopened(page, await page.getByLabel('Dot title').inputValue())
      await page.getByLabel('Dot title').fill(title)
      await editor(page, 'JS').evaluate((a) => {
        const noise = Array.from({ length: 40 }, () => crypto.getRandomValues(new Uint8Array(12_000)).toBase64()).join('')
        a.value = `/*${noise}*/`
        a.dispatchEvent(new InputEvent('input'))
      })
      await saved(page)
      if (title === 'One') await page.evaluate(() => {
        const free = 5 * 1024 * 1024 - JSON.stringify(localStorage).length - 900_000
        localStorage.setItem('filler', 'x'.repeat(free))
      })
    }
    const names = await (await openDrawer(page)).getByRole('listitem').allInnerTexts()
    assert.match(names[0], /^Three/)
    assert.ok(!names.some((n) => n.startsWith('One')), names.join())
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError') } }))
    await page.goto(srv.url)
    await editor(page, 'HTML').fill('<p>still works</p>')
    await saved(page)
    await (await openDrawer(page)).getByText('Dots you edit show up here').waitFor()
  })

  /** Fills an editor, with the caret where | is, and types. */
  const write = async (page, name, start, text) => {
    const area = editor(page, name)
    const loaded = area.evaluate((a) => new Promise((done) => {
      const check = () => (a.hasAttribute('aria-autocomplete') ? done() : setTimeout(check, 20))
      check()
    }))
    await area.focus()
    await loaded
    await area.fill(start.replace('|', ''))
    await area.evaluate((a, i) => a.setSelectionRange(i, i), start.indexOf('|'))
    await page.keyboard.type(text)
    return area
  }

  scenario('Tab accepts a suggestion; Escape, Tab still leaves', async (page) => {
    const css = await write(page, 'CSS', 'p {\n  |\n}', 'backgr')
    const list = page.getByRole('listbox', { name: 'Suggestions' })
    await list.waitFor()
    const active = () => css.evaluate((a) => document.getElementById(a.getAttribute('aria-activedescendant'))?.textContent)
    assert.equal(await active(), 'background')
    await page.evaluate(axe)
    const { violations } = await page.evaluate(() => axe.run({ exclude: ['iframe'] }, { iframes: false }))
    assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html)}`), [])
    await page.keyboard.press('ArrowDown')
    assert.notEqual(await active(), 'background')
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Tab')
    assert.equal(await css.inputValue(), 'p {\n  background: ;\n}')
    assert.equal(await list.count(), 0)
    await page.keyboard.press('ControlOrMeta+z')
    assert.equal(await css.inputValue(), 'p {\n  backgr\n}')

    await write(page, 'CSS', 'p {\n  |\n}', 'marg')
    await list.waitFor()
    await page.keyboard.press('Escape')
    assert.equal(await list.count(), 0)
    await page.keyboard.press('Tab')
    assert.equal(await css.evaluate((a) => document.activeElement === a), false)
    assert.equal(await css.inputValue(), 'p {\n  marg\n}')
  })

  scenario('suggests what fits the language and the dot', async (page) => {
    const js = await write(page, 'JS', '|', 'document.querySelectorA')
    await page.keyboard.press('Tab')
    assert.equal(await js.inputValue(), 'document.querySelectorAll')
    await write(page, 'HTML', '|', '<p class="special-card">')
    await write(page, 'CSS', '|', '.spec')
    await page.getByRole('option', { name: 'special-card' }).click()
    assert.equal(await editor(page, 'CSS').inputValue(), '.special-card')
    await write(page, 'JS', '|', '// docu')
    assert.equal(await page.getByRole('listbox').count(), 0, 'not in comments')
  })

  scenario('Tab expands Emmet abbreviations, and indents otherwise', async (page) => {
    const after = async (name, start, text) => {
      const area = await write(page, name, start, text)
      await page.keyboard.press('Tab')
      return area.evaluate((a) => a.value.slice(0, a.selectionStart) + '|' + a.value.slice(a.selectionStart))
    }
    assert.equal(await after('HTML', '  |', 'ul>li.a$*2'), '  <ul>\n    <li class="a1">|</li>\n    <li class="a2"></li>\n  </ul>')
    assert.equal(await after('HTML', '|', 'section'), '<section>|</section>')
    assert.match(await after('HTML', '|', '!'), /^<!DOCTYPE html>[^]*<body>\n\s*\|\n<\/body>/)
    assert.equal(await after('HTML', '|', 'just words'), 'just words  |')
    assert.equal(await after('CSS', 'p {\n  |\n}', 'm10'), 'p {\n  margin: 10px;|\n}')
    assert.equal(await after('CSS', 'p {\n  |\n}', 'df'), 'p {\n  display: flex;|\n}')
    assert.equal(await after('JS', '|', 'ul>li'), 'ul>li  |')
  })

  scenario('a click elsewhere closes the suggestions', async (page) => {
    const js = editor(page, 'JS')
    await js.fill('keep this\nline two\n')
    await js.press('Control+End')
    await js.pressSequentially('cons', { delay: 30 })
    await page.getByRole('listbox').waitFor()
    await js.click({ position: { x: 60, y: 5 } })
    await page.getByRole('listbox').waitFor({ state: 'hidden' })
    await page.keyboard.press('Tab') // Must not replace what lies between the caret and the word.
    assert.equal((await js.inputValue()).replace(/ +/g, ' '), 'keep this\nline two\ncons')
  })

  scenario('an edit brings the dot back after a link in it was followed', async (page) => {
    await editor(page, 'HTML').fill('<a href="data:text/html,elsewhere">go</a>')
    await result(page).getByText('go').click()
    await result(page).getByText('elsewhere').waitFor()
    await editor(page, 'HTML').fill('<b>back</b>')
    await result(page).getByText('back').waitFor()
  })

  scenario('taking a script out of the HTML also takes out what it did', async (page) => {
    await editor(page, 'HTML').fill('<p>x</p><script>document.body.append("made")</script>')
    await result(page).getByText('made').waitFor()
    await editor(page, 'HTML').fill('<p>x</p>')
    await result(page).getByText('made').waitFor({ state: 'detached' })
  })

  scenario('a dot does not hear the messages that update it, and may contain <!--', async (page) => {
    await editor(page, 'JS').fill('addEventListener("message", () => document.body.append("heard")); document.body.append(/<!--/u.test("<!--"))')
    await result(page).getByText('true').waitFor()
    await page.evaluate(() => performance.clearMarks('patch-painted'))
    await editor(page, 'CSS').fill('p {}')
    await page.waitForFunction(() => performance.getEntriesByName('patch-painted').length)
    assert.equal(await result(page).locator('body').innerText(), 'true')
  })

  scenario('runs a loop next to deeply nested code', async (page) => {
    await editor(page, 'JS').fill(`for (let i = 0; i < 1; i++); document.body.append("sum " + (${Array(3000).fill('1').join('+')}))`)
    await result(page).getByText('sum 3000').waitFor()
  })

  scenario('a slow save never overwrites a later one', async (page) => {
    await page.waitForTimeout(700) // The worker has started.
    await leaveClipboard(page)
    await page.evaluate(async () => {
      const area = document.querySelector('#html textarea')
      const type = (text) => {
        area.value = text
        area.dispatchEvent(new InputEvent('input'))
      }
      type(Array.from({ length: 60_000 }, () => Math.random().toString(36)).join('').slice(0, 700_000))
      const copy = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Copy link')
      copy.click()
      type('tiny')
      copy.click()
    })
    await page.waitForTimeout(1500)
    assert.ok(page.url().length < 200, `link has ${page.url().length} characters`)
    await page.reload()
    await result(page).getByText('tiny').waitFor()
  })

  scenario('Back right after an edit keeps the edit, and the dot it goes to', async (page) => {
    await makeDot(page, 'Start', '<p>original</p>')
    await choose(page, 'start', 'Fork')
    await page.getByText('Forked').waitFor()
    await page.evaluate(() => {
      const area = document.querySelector('#html textarea')
      area.value = '<p>last edit</p>'
      area.dispatchEvent(new InputEvent('input'))
      history.back()
    })
    await reopened(page, 'Start')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>original</p>')
    await (await openDrawer(page)).getByRole('button', { name: 'Start (fork)' }).click()
    await reopened(page, 'Start (fork)')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>last edit</p>')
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

  const htmlFile = (text, name = 'page.html', mimeType = 'text/html') => ({ name, mimeType, buffer: Buffer.from(text) })
  const load = async (page, file) => {
    const chooser = page.waitForEvent('filechooser')
    await choose(page, 'start', 'Load HTML file…')
    await (await chooser).setFiles(file)
  }
  const panes = (page) => Promise.all(['HTML', 'CSS', 'JS'].map((name) => editor(page, name).inputValue()))
  const PAGE = `<!DOCTYPE html>\r
<html lang="de">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Caf&eacute; &amp; more</title>
    <link rel="stylesheet" href="data:text/css,p{color:red}">
    <style>
      p { color: rgb(1, 2, 3) }
    </style>
    <script type="application/json" id="data">{"a": 1}</script>
    <script>
      const one = 1
    </script>
  </head>
  <body class="a>b" data-x>
    <!-- <style>not me</style> -->
    <p id="out" hidden>Text &nbsp; <br/></p>
    <style media="print">p { margin: 0 }</style>
    <noscript><style>p { display: none }</style></noscript>
    <script>out.hidden = false; out.append('one ' + one)</script>
    <p>after</p>
    <script type="module">
      import x from 'data:text/javascript,export default 1'
    </script>
    <script type="module">out.append(' module')</script>
  </body>
</html>
`

  scenario('loads an HTML file, split into the three editors', async (page) => {
    await makeDot(page, 'Before', '<p>before</p>')
    await load(page, htmlFile(PAGE))
    await reopened(page, 'Café & more')
    const [html, css, js] = await panes(page)
    assert.equal(html, `<html lang="de">
    <script type="application/json" id="data">{"a": 1}</script>
  <body class="a>b" data-x>
    <!-- <style>not me</style> -->
    <p id="out" hidden>Text &nbsp; <br/></p>
    <noscript><style>p { display: none }</style></noscript>
    <p>after</p>
    <script type="module">
      import x from 'data:text/javascript,export default 1'
    </script>
  </body>
</html>`)
    assert.equal(css, `@import url("data:text/css,p{color:red}");\n\np { color: rgb(1, 2, 3) }\n\n@media print {\np { margin: 0 }\n}`)
    assert.equal(js, `const one = 1\n\nout.hidden = false; out.append('one ' + one)\n\nout.append(' module')`)
    await result(page).getByText('one 1 module').waitFor()
    assert.equal(await result(page).locator('#out').evaluate((p) => getComputedStyle(p).color), 'rgb(1, 2, 3)', 'the CSS still wins over the stylesheet')
    assert.equal(await result(page).locator('body').getAttribute('class'), 'a>b')
    const items = (await openDrawer(page)).getByRole('listitem')
    assert.deepEqual((await items.allInnerTexts()).map((s) => s.split('\n')[0]), ['Café & more', 'Before'])
    await page.keyboard.press('Escape')
    await page.goBack()
    await reopened(page, 'Before')
    assert.equal((await panes(page))[0], '<p>before</p>')
  })

  scenario('loading keeps a dot that was only opened, and its last edit', async (page, context) => {
    await makeDot(page, 'Shared', '<p>shared</p>')
    const link = page.url()
    await page.evaluate(() => localStorage.clear())
    const other = await context.newPage()
    await other.goto(link)
    await reopened(other, 'Shared')
    await load(other, htmlFile('<p>loaded</p>', 'my file.htm'))
    await reopened(other, 'my file')
    await editor(other, 'HTML').fill('<p>edited</p>')
    await load(other, htmlFile('<p>third</p>', 'third.html'))
    await reopened(other, 'third')
    const items = (await openDrawer(other)).getByRole('listitem')
    assert.deepEqual((await items.allInnerTexts()).map((s) => s.split('\n')[0]), ['third', 'my file', 'Shared'])
    await items.getByText('my file').click()
    await reopened(other, 'my file')
    assert.equal((await panes(other))[0], '<p>edited</p>')
  })

  scenario('a dropped file loads, and other files do not', async (page) => {
    const drop = (name, type) => editor(page, 'CSS').evaluate((area, [name, type]) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File(['<b>dropped</b><style>b { top: 0 }</style>'], name, { type }))
      const send = (type) => area.dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }))
      const taken = !send('dragover')
      const shown = document.documentElement.hasAttribute('data-dropping')
      return [taken, shown, !send('drop'), document.documentElement.hasAttribute('data-dropping')]
    }, [name, type])
    assert.deepEqual(await drop('photo.png', 'image/png'), [true, true, true, false])
    await page.getByText('Not loaded: this is not an HTML file').waitFor()
    await drop('dropped.html', 'text/html')
    await reopened(page, 'dropped')
    assert.deepEqual(await panes(page), ['<b>dropped</b>', 'b { top: 0 }', ''])
  })

  scenario('a file that does not fit in a link leaves the dot alone', async (page) => {
    await makeDot(page, 'Stays', '<p>stays</p>')
    const noise = Array.from({ length: 1_200_000 }, () => String.fromCharCode(97 + Math.random() * 26)).join('')
    await load(page, htmlFile(noise + noise))
    await page.getByText('Not loaded: this file is too large').waitFor()
    assert.equal((await panes(page))[0], '<p>stays</p>')
  })

  scenario('saves a page that works, and loads again as the same dot', async (page) => {
    const save = async () => {
      const download = page.waitForEvent('download')
      await choose(page, 'share', 'Save as HTML')
      const file = await download
      return [file.suggestedFilename(), readFileSync(await file.path(), 'utf8')]
    }
    const code = ['<p id="x">\n  Grüße 👋 <br/>\n</p>', 'p { color: rgb(1, 2, 3) }\n\nb {}', 'x.append(" </script> `ok`")\n\n// two']
    await page.getByLabel('Dot title').fill('A/B: <b> & c')
    for (const [i, name] of ['HTML', 'CSS', 'JS'].entries()) await editor(page, name).fill(code[i])
    const [name, text] = await save()
    assert.equal(name, 'A-B- -b- & c.html')
    await page.getByText(`Saved as ${name}`).waitFor()
    const alone = await page.context().newPage()
    await alone.setContent(text)
    assert.equal(await alone.locator('p').innerText(), 'Grüße 👋\n</script> `ok`')
    assert.equal(await alone.title(), 'A/B: <b> & c')
    await alone.close()
    await page.getByRole('link', { name: 'New dot' }).click()
    await page.waitForFunction(() => !location.hash)
    await load(page, htmlFile(text))
    await reopened(page, 'A/B: <b> & c')
    assert.deepEqual(await panes(page), [code[0], code[1], code[2].replace('</', '<\\/')])

    // HTML that is a whole page takes in the rest, instead of going inside another page.
    await editor(page, 'HTML').fill('<!doctype html><html lang="de"><head><title>Old</title></head><body class="k"><p id="x">hi</p></body></html>')
    const [, whole] = await save()
    for (const tag of ['<!doctype', '<html', '<head', '<title', '<body', '<style', '<script', 'charset', '"viewport"']) assert.equal(whole.split(tag).length, 2, `${tag} in ${whole}`)
    await load(page, htmlFile(whole))
    await page.waitForFunction(() => document.querySelector('#html textarea')?.value.startsWith('<html lang="de">'))
    assert.deepEqual(await panes(page), ['<html lang="de">\n\n<body class="k"><p id="x">hi</p>\n</body></html>', code[1], code[2].replace('</', '<\\/')])
  })

  scenario('copies three Markdown code blocks', async (page) => {
    await editor(page, 'HTML').fill('<p>x</p>')
    await editor(page, 'JS').fill('// ```\nlet a')
    await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { window.copied = text } }) // See leaveClipboard.
    await choose(page, 'share', 'Copy as Markdown')
    await page.getByText('Copied as Markdown').waitFor()
    assert.equal(await page.evaluate(() => window.copied), '```html\n<p>x</p>\n```\n\n```css\n\n```\n\n````js\n// ```\nlet a\n````\n')
  })

  scenario('the menus of split buttons work by keyboard and fit on small screens', async (page) => {
    for (const [menu, items] of [['start', ['Fork', 'Load HTML file…']], ['share', ['Save as HTML', 'Copy as Markdown']]]) {
      const chevron = page.getByRole('button', { name: `More ways to ${menu}` })
      await chevron.press('Enter')
      for (const name of items) {
        await page.keyboard.press('Tab')
        const at = await page.getByRole('button', { name }).evaluate((b) => [b === document.activeElement, b.getBoundingClientRect().left >= 0, b.getBoundingClientRect().right <= innerWidth])
        assert.deepEqual(at, [true, true, true], name)
      }
      await page.evaluate(axe)
      const { violations } = await page.evaluate(() => axe.run({ exclude: ['iframe'] }, { iframes: false }))
      assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html)}`), [])
      await page.keyboard.press('Escape')
      assert.equal(await page.getByRole('button', { name: items[0] }).count(), 0)
      assert.ok(await chevron.evaluate((b) => b === document.activeElement), 'the focus returns')
    }
  }, { viewport: { width: 320, height: 700 } })


  const openPreview = async (page, context) => {
    const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: 'Preview' }).click()])
    tab.on('pageerror', (e) => { if (!e.stack?.includes('srcdoc')) assert.fail(e.message) })
    return tab
  }
  const NO_EDITOR = 'This preview needs its editor'

  scenario('a preview tab shows only the result, and follows edits', async (page, context) => {
    await editor(page, 'HTML').fill('<p>one</p><input>')
    await result(page).getByText('one').waitFor()
    const tab = await openPreview(page, context)
    await result(tab).getByText('one').waitFor()
    assert.equal(await tab.getByRole('textbox', { name: 'HTML code' }).count(), 0)
    assert.equal(await tab.evaluate(() => opener), null)
    assert.match(tab.url(), /#view=[\w-]+$/, 'the link holds no code')

    // HTML and CSS are patched in: what was typed into the dot stays.
    await result(tab).locator('input').fill('kept')
    await editor(page, 'CSS').fill('p { color: rgb(1, 2, 3) }')
    await editor(page, 'HTML').fill('<p>two</p><input>')
    await result(tab).getByText('two').waitFor()
    assert.equal(await result(tab).getByText('two').evaluate((p) => getComputedStyle(p).color), 'rgb(1, 2, 3)')
    assert.equal(await result(tab).locator('input').inputValue(), 'kept')

    await editor(page, 'JS').fill('for (const p of document.querySelectorAll("p")) p.append(" ran")')
    await result(tab).getByText('two ran').waitFor()
    await page.getByLabel('Dot title').fill('Named')
    await tab.waitForFunction(() => document.title === 'Named · Preview')
  })

  scenario('a preview tab survives reloads of both tabs, and follows into a fork', async (page, context) => {
    await makeDot(page, 'Start', '<p>one</p>')
    const tab = await openPreview(page, context)
    await result(tab).getByText('one').waitFor()
    await tab.reload()
    await result(tab).getByText('one').waitFor()
    await page.reload()
    await result(page).getByText('one').waitFor()
    await editor(page, 'HTML').fill('<p>two</p>')
    await result(tab).getByText('two').waitFor()

    const before = tab.url()
    await choose(page, 'start', 'Fork')
    await page.getByText('Forked').waitFor()
    await editor(page, 'HTML').fill('<p>three</p>')
    await result(tab).getByText('three').waitFor()
    assert.notEqual(tab.url(), before)
    assert.equal(tab.url(), await page.getByRole('link', { name: 'Preview' }).evaluate((a) => a.href))
    await tab.waitForFunction(() => document.title === 'Start (fork) · Preview')
  })

  scenario('a preview tab comes back after the dot has left its page', async (page, context) => {
    await editor(page, 'HTML').fill('<a href="about:blank">leave</a>')
    await result(page).getByText('leave').waitFor()
    const tab = await openPreview(page, context)
    await result(tab).getByText('leave').click()
    await result(tab).getByText('leave').waitFor({ state: 'detached' })
    await editor(page, 'HTML').fill('<p>back</p>')
    await result(tab).getByText('back').waitFor()
  })

  scenario('a preview without its editor shows no dot, until the editor opens', async (page, context) => {
    await makeDot(page, 'Mine', '<p>one</p>')
    const link = page.url()
    const tab = await openPreview(page, context)
    await result(tab).getByText('one').waitFor()

    // Someone else, also when code is put into the link.
    const stranger = await browser.newContext()
    try {
      const other = await stranger.newPage()
      await other.goto(tab.url() + '&dot=' + link.split('#dot=')[1])
      await other.getByRole('heading', { name: NO_EDITOR }).waitFor()
      assert.equal(await other.locator('iframe').count(), 0)
    } finally {
      await stranger.close()
    }

    await page.goto('about:blank')
    await tab.reload()
    await tab.getByRole('heading', { name: NO_EDITOR }).waitFor()
    await tab.evaluate(axe)
    const { violations } = await tab.evaluate(() => axe.run())
    assert.deepEqual(violations.map((v) => v.id), [])
    await page.goBack()
    await result(tab).getByText('one').waitFor()
    assert.equal(await tab.getByText(NO_EDITOR).count(), 0)
  })

  for (const colorScheme of ['light', 'dark']) for (const width of [1280, 320]) {
    scenario(`no axe violations (${colorScheme}, ${width}px)`, async (page) => {
      await editor(page, 'CSS').focus()
      await page.evaluate(axe)
      // The dot itself is the author's responsibility.
      const { violations } = await page.evaluate(() => axe.run({ exclude: ['iframe'] }, { iframes: false }))
      assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target + ' ' + n.any[0]?.message)}`), [])
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling')
    }, { colorScheme, viewport: { width, height: 700 } })
  }
})
