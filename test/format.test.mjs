// Format code: what it must keep, and how it behaves in the app.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { format } from '../packages/dot/src/format.ts'
import { createScenarios, editor, openDots, result, run, said, saved, spoken } from './harness.mjs'

const PAGE = `<h1>Hello  <b>big</b><i>world</i></h1>
<ul><li>One<li>Two</ul>
<button onclick="go( 1 )"
   class="a  b">Go</button><button>Stop</button> <button>Wait</button>
<pre>  keep
   me</pre><textarea>  and
 me</textarea>
<div><div><p>Text with <a href="#a">a link</a>, <em>stress</em><img alt=""><span>and</span><span>more</span></p></div></div>
<svg viewBox="0 0 5 5" width="20"><g><path d="M0 0h5"/></g></svg>
<label>Name<input value="  x  "></label><select><option>1<option>2</select>
<table><tr><td>1<td>2</table><script>if(a){b( )}</script>`
const bench = new URL('../bench/types/', import.meta.url)
const SAMPLES = {
  html: [PAGE],
  css: [readFileSync(new URL('../apps/dotsixteen/src/core/knob.css', import.meta.url), 'utf8'), '.a{ &:hover{color:red} @container (width > 30em){ b{ color:red } } }\n@property --x{syntax:"<angle>";inherits:false}'],
  js: readdirSync(bench, { recursive: true }).filter((f) => /[\\/]/.test(f) && f.endsWith('.js')).map((f) => readFileSync(new URL(f, bench), 'utf8')),
}

test('formats each language', () => {
  assert.deepEqual(format({ html: '<div><p>1</p>\n   <p>2</p></div>', css: 'a{color:red;b{top:0}}', js: "if(a){\nb( 'x' )\n}\n\n\n\n[1,2].map(n=>n*2)" }), {
    html: '<div>\n  <p>1</p>\n  <p>2</p>\n</div>',
    css: 'a {\n  color: red;\n\n  b {\n    top: 0\n  }\n}',
    js: "if (a) {\n  b('x')\n}\n\n[1, 2].map(n => n * 2)",
  })
  assert.deepEqual(format({ html: '', css: '', js: '' }), { html: '', css: '', js: '' })
})

test('refuses rather than lose a comment', () => {
  assert.throws(() => format({ js: 'a/* b */`c`' }), /More than spaces would change in the JS/)
})

test('a second time changes nothing', () => {
  for (const [language, all] of Object.entries(SAMPLES)) for (const code of all) {
    const once = format({ [language]: code })[language]
    assert.notEqual(once, code)
    assert.equal(format({ [language]: once })[language], once)
  }
})

describe('format code', () => {
  const { scenario } = createScenarios()
  const caret = (area) => area.evaluate((a) => [a.selectionStart, a.selectionEnd])

  scenario('by command: all three languages, as one step to undo, also after a reload', async (page) => {
    const [html, css, js, md] = ['HTML', 'CSS', 'JS', 'README.md'].map((n) => editor(page, n))
    const all = () => Promise.all([html, css, js, md].map((e) => e.inputValue()))
    await html.fill('<div><p>1</p></div>')
    await css.fill('p{color:red}')
    await js.fill('let a=1')
    await md.fill('*  a\n\n\n\n*  b')
    const before = await all()
    // The knob comes a second after the start.
    const steps = () => page.waitForFunction(() => document.querySelector('.knob')?.ariaValueText).then((text) => text.jsonValue()).then(parseInt)
    const count = await steps()
    await run(page, 'format')
    await said(page, 'Formatted HTML, CSS, JS')
    const after = ['<div>\n  <p>1</p>\n</div>', 'p {\n  color: red\n}', 'let a = 1', before[3]]
    assert.deepEqual(await all(), after)
    assert.equal(await steps(), count + 1)
    await run(page, 'undo')
    assert.deepEqual(await all(), before)
    await run(page, 'redo')
    assert.deepEqual(await all(), after)
    await saved(page)
    await page.reload()
    await result(page).locator('body').waitFor({ state: 'attached' })
    await js.click()
    await page.keyboard.press('ControlOrMeta+z')
    assert.deepEqual(await all(), before)
    await page.keyboard.press('ControlOrMeta+Shift+z')
    assert.deepEqual(await all(), after)
    await run(page, 'format')
    await said(page, 'Already formatted')
  })

  scenario('by key, from anywhere, and the cursor stays at its character', async (page) => {
    const [css, js] = [editor(page, 'CSS'), editor(page, 'JS')]
    await css.fill('p{color:red}')
    await js.fill('if(a){\nb(1)\n}')
    await page.waitForTimeout(1200) // The key comes with the search, a second after the start.
    await js.evaluate((a) => a.setSelectionRange(7, 8))
    await page.keyboard.press('ControlOrMeta+s')
    await said(page, 'Formatted CSS, JS')
    assert.equal(await js.inputValue(), 'if (a) {\n  b(1)\n}')
    assert.deepEqual(await caret(js), [11, 12])
    assert.equal(await css.inputValue(), 'p {\n  color: red\n}')
    await css.fill('p{color:red}')
    await page.getByLabel('Dot title').focus()
    await page.keyboard.press('ControlOrMeta+s')
    await said(page, 'Formatted CSS')
    // The browser would offer to save the page of the editor, also while the dots are open.
    const isLeftToBrowser = () => page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, metaKey: true, cancelable: true })))
    await openDots(page)
    assert.equal(await isLeftToBrowser(), false)
  })

  scenario('what is typed while the formatter loads is kept', async (page, context) => {
    const js = editor(page, 'JS')
    await js.fill('let a=1')
    await page.waitForTimeout(1200)
    const { promise, resolve } = Promise.withResolvers()
    await context.route('**/format-*.js', async (route) => { await promise; await route.continue() })
    await page.keyboard.press('ControlOrMeta+s')
    await page.keyboard.type('2')
    resolve()
    await said(page, 'Not formatted: the code has changed')
    assert.equal(await js.inputValue(), 'let a=12')
  })

  scenario('says it when the formatter does not load, and the code stays', async (page, context) => {
    await context.route('**/format-*.js', (route) => route.abort())
    await editor(page, 'JS').fill('let a=1')
    await run(page, 'format')
    await page.getByText('Not formatted:').first().waitFor()
    assert.equal(await editor(page, 'JS').inputValue(), 'let a=1')
  })

  scenario('a formatted page looks the same', async (page) => {
    const shot = async (html) => {
      const tab = await page.context().newPage()
      await tab.setContent(`<!doctype html><body>${html}`)
      const image = await tab.screenshot({ animations: 'disabled' })
      await tab.close()
      return image.toString('base64')
    }
    const { html } = format({ html: PAGE })
    assert.notEqual(html, PAGE)
    assert.equal(await shot(html), await shot(PAGE))
  })
})
