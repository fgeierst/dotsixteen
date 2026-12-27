// <dot-sixteen> on the pages of others, and the page for an <iframe>: what the app never meets, because its page is its own.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import { deflateRawSync } from 'node:zlib'
import * as playwright from 'playwright'
import { serve } from '../bench/lib/serve.mjs'

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const link = (...dot) => `#dot=1${deflateRawSync(JSON.stringify(dot)).toString('base64url')}`

const CARD = `<dot-sixteen label="Card">
<pre data-lang="html">&lt;button>Press&lt;/button>&lt;p>0&lt;/p></pre>
<pre data-lang="css">
button { color: rgb(1, 2, 3) }</pre>
<pre data-lang="js">document.querySelector('button').onclick = () => document.querySelector('p').textContent++</pre></dot-sixteen>`

let browser, ours, theirs, pages
before(async () => {
  browser = await playwright[process.env.BROWSER ?? 'chromium'].launch() // Or firefox, or webkit.
  ours = await serve('dist')
  const server = createServer((req, res) => {
    const { body, csp } = pages[req.url] ?? {}
    if (!body) return res.writeHead(404).end()
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...(csp && { 'content-security-policy': csp }) })
      .end(`<!doctype html><html lang="de"><head><title>Theirs</title><script type="module" src="${ours.url}/embed/dot-sixteen.js"></script></head><body><main><h1>Theirs</h1>${body}</main></body></html>`)
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  theirs = { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close() } }
  pages = {
    '/two': { body: `${CARD}<dot-sixteen label="Other" src="${ours.url}/${link('T', '<p id=other>Other</p>', '', '')}" view="result"></dot-sixteen>` },
    '/bad': { body: `<dot-sixteen src="${ours.url}/#dot=1nonsense">Look at <a href="/two">two</a></dot-sixteen>` },
    '/no-eval': { body: CARD, csp: `script-src 'unsafe-inline' ${ours.url}; worker-src blob: ${ours.url}` },
    '/no-worker': { body: CARD, csp: `script-src 'unsafe-inline' ${ours.url}; worker-src 'none'` },
    '/strict': { body: CARD, csp: `script-src ${ours.url}; style-src 'self'; worker-src 'none'` },
    '/lesson': { body: ['split', 'result', 'result'].map((view, i) => `<p style="height: 400vh">Text</p><dot-sixteen label="Dot ${i}" view="${view}"><pre data-lang="html">&lt;button>Press ${i}&lt;/button></pre></dot-sixteen>`).join('') },
    '/frame': { body: `<iframe title="A dot" width="900" height="500" src="${ours.url}/embed/${link('Framed', '<p>In a frame</p>', '', '')}"></iframe>`, csp: `script-src 'none'; frame-src ${ours.url}` },
  }
})
after(async () => {
  await browser.close()
  ours.close()
  theirs.close()
})

const scenario = (name, path, fn) => test(name, { timeout: 30_000 }, async () => {
  const context = await browser.newContext()
  const page = await context.newPage()
  const errors = []
  // Errors of the dot are fine. Those of parsing and of imports do not say where they come from, and Safari also has them from module.ts.
  page.on('pageerror', (e) => { if (e.name !== 'SyntaxError' && !/srcdoc|dot\.js|specifier|Module name/.test(e.stack + e.message)) errors.push(e.message) })
  try {
    await page.goto(theirs.url + path)
    await fn(page, context)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
  }
})
const code = (page, name) => page.getByRole('textbox', { name: `${name} code` })
const result = (page, name = 'Card') => page.locator(`dot-sixteen[label="${name}"]`).frameLocator('iframe:not([inert])')
const check = (page, js) => page.evaluate((js) => document.querySelector('dot-sixteen').check(js), js)
const replace = async (page, name, text) => {
  await code(page, name).fill(text)
}
const accessible = async (page) => {
  await page.evaluate(axe)
  const found = await page.evaluate(async () => (await window.axe.run({ exclude: ['iframe'] }, { iframes: false, rules: { 'target-size': { enabled: true } } })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html + n.failureSummary).join('\n')}`))
  assert.deepEqual(found, [])
}

scenario('is one file, and shows the dot before anything else has loaded', '/two', async (page) => {
  const loaded = []
  page.on('request', (r) => r.url().startsWith(`${ours.url}/embed/`) && loaded.push(r.url().split('/').at(-1)))
  // Whatever else it loads does not come.
  await page.route(`${ours.url}/embed/assets/*`, () => {})
  await page.reload()
  await result(page).getByRole('button').waitFor()
  assert.equal(loaded[0], 'dot-sixteen.js')
  assert.ok(loaded.slice(1).every((file) => file.startsWith('worker-')), loaded.join())
})

scenario('two dots on a page of another origin', '/two', async (page) => {
  await result(page).getByRole('button').click()
  await result(page).getByText('1', { exact: true }).waitFor()
  await result(page, 'Other').getByText('Other').waitFor()
  assert.equal(await result(page).locator('html').getAttribute('lang'), 'de')
  await accessible(page)

  // The page can give it colors.
  await page.addStyleTag({ content: 'dot-sixteen { --bg: rgb(1, 1, 1) }' })
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('dot-sixteen').shadowRoot.querySelector('.dot')).backgroundColor), 'rgb(1, 1, 1)')

  // An edit is patched in, so what the script has done stays.
  await page.evaluate(() => { window.changes = 0; document.addEventListener('change', (e) => { if (e.target.localName === 'dot-sixteen') window.changes++ }) })
  await replace(page, 'CSS', 'button { color: rgb(4, 5, 6) }')
  assert.equal(await check(page, `return getComputedStyle(document.querySelector('button')).color`), 'rgb(4, 5, 6)')
  assert.equal(await check(page, `return document.querySelector('p').textContent`), '1')
  assert.equal(await page.evaluate(() => window.changes), 1)
  assert.deepEqual(await page.evaluate(() => document.querySelector('dot-sixteen').dot.css), 'button { color: rgb(4, 5, 6) }')
  assert.equal(await page.evaluate(() => document.querySelector('[label=Other]').dot.html), '<p id=other>Other</p>')

  // Undo works across its editors, and stays in its dot.
  await code(page, 'CSS').press('ControlOrMeta+z')
  assert.equal(await code(page, 'CSS').inputValue(), 'button { color: rgb(1, 2, 3) }')
})

scenario('a check sees the last edit, and tells what went wrong', '/two', async (page) => {
  await replace(page, 'JS', `document.querySelector('p').textContent = 'run'; for (let i = 0; i < 3; i++);`)
  assert.equal(await check(page, `return document.querySelector('p').textContent`), 'run')
  assert.deepEqual(await check(page, `await 0; return { list: [1, 2] }`), { list: [1, 2] })
  await assert.rejects(check(page, `throw new TypeError('no button')`), /no button/)
  await assert.rejects(check(page, 'this is no code'), /Error/)
  await assert.rejects(check(page, 'return () => {}'), /Error/)
  assert.equal(await check(page, 'return 1'), 1)
})

scenario('errors, suggestions and the way out by keyboard', '/two', async (page) => {
  await replace(page, 'JS', '\nmissing()')
  await page.getByText('JS line 2: missing is not defined').waitFor()
  await accessible(page)
  await replace(page, 'JS', '')
  await page.getByText('missing is not defined').waitFor({ state: 'hidden' })

  // Words of this dot, and types from the worker.
  await page.waitForTimeout(1200)
  await code(page, 'JS').pressSequentially('document.querySel')
  await page.getByRole('option', { name: 'querySelector', exact: true }).waitFor()
  await page.keyboard.press('Tab')
  assert.equal(await code(page, 'JS').inputValue(), 'document.querySelector')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Tab')
  assert.notEqual(await page.evaluate(() => document.activeElement.shadowRoot?.activeElement?.localName), 'textarea')
})

scenario('running a dot needs no worker', '/two', async (page) => {
  // Not typed: the suggestions in the JS editor do need one.
  await page.evaluate(() => { document.querySelector('dot-sixteen').dot = { html: '<p>', js: `let n = 0; for (const x of [1, 2]) while (n < 5) n += x; document.querySelector('p').textContent = 'sum ' + n` } })
  assert.equal(await check(page, `return document.querySelector('p').textContent`), 'sum 5')
  await page.waitForTimeout(700)
  assert.equal(page.workers().length, 0)
})

scenario('removed, put back and moved', '/two', async (page) => {
  await replace(page, 'HTML', '<p>kept</p>')
  await page.evaluate(() => { window.el = document.querySelector('dot-sixteen'); window.pending = window.el.check('await new Promise(() => {})').catch((e) => e.message); })
  await page.waitForTimeout(300)
  await page.evaluate(() => window.el.remove())
  assert.match(await page.evaluate(() => window.pending), /removed/)
  await assert.rejects(page.evaluate(() => window.el.check('return 1')), /not running/)
  await page.waitForTimeout(1200) // Nothing that was due may still come.
  assert.equal(await page.evaluate(() => window.el.shadowRoot.childElementCount), 0)
  await page.evaluate(() => document.querySelector('main').append(window.el))
  await result(page).getByText('kept').waitFor()
  await page.evaluate(() => { window.el.dot = { html: '<p>new</p>' } })
  await result(page).getByText('new').waitFor()
  // Moved as a whole, it goes on.
  await page.evaluate(() => window.el.check('self.mark = 1'))
  await page.evaluate(() => document.querySelector('main').moveBefore(window.el, document.querySelector('h1')))
  assert.equal(await page.evaluate(() => window.el.check('return self.mark')), 1)
})

scenario('a link that holds no dot leaves the content of the page', '/bad', async (page) => {
  await page.getByText('This link holds no dot').waitFor()
  assert.ok(await page.getByRole('link', { name: 'two' }).isVisible())
})

scenario('without eval, dots run the same', '/no-eval', async (page) => {
  await replace(page, 'JS', `document.querySelector('p').textContent = await 'module'`)
  assert.equal(await check(page, `return document.querySelector('p').textContent`), 'module')
  await replace(page, 'JS', `document.querySelector('p').textContent = 'script'; while (true);`)
  await page.getByText('Stopped a loop that ran too long').waitFor()
  assert.equal(await check(page, `return document.querySelector('p').textContent`), 'script')
  // Half-typed: the last good result stays for a while.
  await check(page, 'self.mark = 1')
  const stays = () => page.evaluate(async () => {
    const el = document.querySelector('dot-sixteen')
    const live = () => el.shadowRoot.querySelector('iframe:not([inert])')
    const was = live()
    const began = performance.now()
    while (live() === was) await new Promise(requestAnimationFrame)
    return performance.now() - began
  })
  for (const broken of ['let a = {', 'import a from "a"; let b = {', 'await 1; let c = {']) {
    const [time] = await Promise.all([stays(), replace(page, 'JS', broken)])
    assert.ok(time > 500, `${broken} after ${time} ms`)
  }
  // Only parsed, and not run, outside of the dot.
  for (const [i, js] of ['}; LEAK; {', 'await 1; LEAK', 'import "data:text/javascript,LEAK"; LEAK'].entries()) {
    await replace(page, 'JS', `${js.replaceAll('LEAK', 'try { parent.leak = 1 } catch {}')} // ${i}`)
    await check(page, 'return 1')
  }
  assert.equal(await page.evaluate(() => window.leak), undefined)
})

scenario('to see whether code parses does not run it', '/no-eval', async (page) => {
  // Each closes whatever it might have been put into. `top` is the page around the dot.
  const run = 'try { top.ran = 1 } catch {}'
  for (const js of [`}; ${run}; {`, `}); ${run}; (() => {`, `}; function onerror() { ${run} } {`, `await 0; ${run}`, `import "x"; ${run}`, `</script><script>${run}`]) {
    await replace(page, 'JS', js)
    await page.waitForTimeout(250)
  }
  assert.equal(await page.evaluate(() => window.ran), undefined)
})

// `while` is a method here, which loops.ts takes for a loop.
const METHOD = `document.querySelector('p').textContent = new (class { while(a) { return a } })().while('ran')`
for (const path of ['/two', '/no-eval']) scenario(`code that the loop guard would break runs without it, on ${path}`, path, async (page) => {
  for (const [i, js] of [METHOD, `${METHOD}; await 0`, `${METHOD}; export {}`].entries()) {
    await replace(page, 'HTML', `<p>${i}</p>`)
    await replace(page, 'JS', js)
    await result(page).getByText('ran', { exact: true }).waitFor()
    // Also from the start, when nothing has been typed.
    await page.evaluate((js) => {
      const el = document.createElement('dot-sixteen')
      el.setAttribute('label', 'First')
      el.dot = { html: '<p>', js }
      document.querySelector('[label=First]')?.remove()
      document.querySelector('main').prepend(el)
      el.scrollIntoView()
    }, js)
    await result(page, 'First').getByText('ran', { exact: true }).waitFor()
    await page.evaluate(() => document.querySelector('[label=First]').remove())
  }
  // And a module that it does not break has it.
  await replace(page, 'JS', `await 0; document.querySelector('p').textContent = 'module'; while (true);`)
  await page.getByText('Stopped a loop that ran too long').waitFor()
})

scenario('without eval and the worker, dots still run, and loops are stopped', '/no-worker', async (page) => {
  await replace(page, 'JS', `document.querySelector('p').textContent = await 'module'`)
  assert.equal(await check(page, `return document.querySelector('p').textContent`), 'module')
  await replace(page, 'JS', `document.querySelector('p').textContent = 'script'; while (true);`)
  assert.equal(await check(page, `return document.querySelector('p').textContent`), 'script')
  await page.getByText('Stopped a loop that ran too long').waitFor()
})

scenario('where no scripts may run, it says so, and the code still shows', '/strict', async (page) => {
  await page.getByText('This page does not let dots run').waitFor()
  await replace(page, 'HTML', '<b>typed</b>')
  assert.equal(await page.evaluate(() => document.querySelector('dot-sixteen')?.shadowRoot.querySelector('.html .code-lines').textContent), '<b>typed</b>')
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector('dot-sixteen').shadowRoot.querySelector('.tag')).color), 'rgba(0, 0, 0, 0)')
})

const runs = (page) => page.evaluate(() => [...document.querySelectorAll('dot-sixteen')].map((el) => !!el.shadowRoot.querySelector('iframe')))

scenario('a dot runs when it is about to be seen, or asked', '/lesson', async (page) => {
  await page.getByRole('button', { name: 'Run, Dot 2' }).waitFor()
  assert.deepEqual(await runs(page), [false, false, false])
  await accessible(page)
  // Its code can be read and changed before.
  await code(page, 'HTML').evaluate((area) => { area.value = '<b>changed</b>'; area.dispatchEvent(new Event('input')) })
  assert.equal(await check(page, `return document.querySelector('b').textContent`), 'changed')
  assert.deepEqual(await runs(page), [true, false, false])
  assert.equal(await page.evaluate(() => scrollY), 0)
  await page.evaluate(() => document.querySelector('[label="Dot 1"]').scrollIntoView())
  await result(page, 'Dot 1').getByText('Press 1').waitFor()
  assert.deepEqual(await runs(page), [true, true, false])
  assert.equal(await page.getByRole('button', { name: 'Run, Dot 1' }).count(), 0)
  // Hidden, it waits as well.
  await page.evaluate(() => { const el = document.querySelector('[label="Dot 2"]'); el.hidden = true; el.scrollIntoView(); document.querySelector('main').prepend(el); scrollTo(0, 0) })
  await page.waitForTimeout(300)
  assert.deepEqual(await runs(page), [false, true, true])
  await page.evaluate(() => { document.querySelector('[label="Dot 2"]').hidden = false })
  await result(page, 'Dot 2').getByText('Press 2').waitFor()
})

scenario('the keyboard gets to every dot, however far', '/lesson', async (page) => {
  await page.getByRole('button', { name: 'Run, Dot 2' }).waitFor()
  await code(page, 'HTML').focus()
  await result(page, 'Dot 0').getByText('Press 0').waitFor()
  for (const i of [0, 1, 2]) {
    await page.keyboard.press('Escape')
    // The frame first, and before that what held its place.
    for (let tabs = 0; tabs < 5 && !(await result(page, `Dot ${i}`).locator('button:focus').count()); tabs++) {
      await page.keyboard.press('Tab')
      await page.locator(`dot-sixteen[label="Dot ${i}"] iframe:not([inert])`).waitFor()
    }
    assert.equal(await result(page, `Dot ${i}`).locator('button:focus').textContent(), `Press ${i}`)
    assert.equal(await page.getByRole('button', { name: `Run, Dot ${i}` }).count(), 0)
  }
})

scenario('a dot that only shows its result gets editors once the page asks for the code', '/two', async (page) => {
  const other = page.locator('dot-sixteen[label=Other]')
  await result(page, 'Other').getByText('Other').waitFor()
  assert.equal(await other.locator('textarea').count(), 0)
  await other.evaluate((el) => el.check('self.mark = 1'))
  await other.evaluate((el) => el.setAttribute('view', 'split'))
  await other.getByRole('textbox', { name: 'HTML code' }).fill('<p>Edited</p>')
  await result(page, 'Other').getByText('Edited').waitFor()
  assert.equal(await other.evaluate((el) => el.check('return self.mark')), 1) // It went on.
})

scenario('in a frame, on a page that allows no scripts at all', '/frame', async (page, context) => {
  const frame = page.frameLocator('iframe[title="A dot"]')
  await frame.frameLocator('iframe:not([inert])').getByText('In a frame').waitFor()
  await frame.getByRole('textbox', { name: 'HTML code' }).fill('<p>Edited</p>')
  await frame.frameLocator('iframe:not([inert])').getByText('Edited').waitFor()
  const open = frame.getByRole('link', { name: 'Open in dotsixteen' })
  const first = link('Framed', '<p>In a frame</p>', '', '')
  for (let i = 0; i < 50 && (await open.getAttribute('href')).endsWith(first); i++) await page.waitForTimeout(20)
  const [tab] = await Promise.all([context.waitForEvent('page'), open.click()])
  await tab.locator('#html textarea').waitFor({ state: 'attached' }) // From a link: the result shows first.
  assert.equal(await tab.locator('#html textarea').inputValue(), '<p>Edited</p>')
  assert.equal(new URL(tab.url()).pathname, '/')

  // Opened by itself, it is the editor.
  await page.goto(`${ours.url}/embed/${first}`)
  await page.waitForURL((url) => url.pathname === '/')
  await page.locator('#html textarea').waitFor({ state: 'attached' })
})
