// Runs the built app in Chromium: `npm test` builds it first. Every scenario ends with a check by axe, see harness.mjs.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe } from 'node:test'
import { accessible, catchCopies, circle, closed, completing, createScenarios, dots, editor, endOfText, keyboard, leaveClipboard, makeDot, newDot, openDots, press, remove, tapDivider, reopened, result, run, said, saved, search, settled, slide, spoken, time, tile, write } from './harness.mjs'

describe('app', { concurrency: 6 }, () => {
  const { scenario, srv, stranger: newStranger } = createScenarios()

  /** As if nobody had opened this dot in this browser yet. */
  const forget = async (page) => {
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await result(page).locator('body').waitFor({ state: 'attached' })
  }

  scenario('edits show in the result and survive a reload', async (page) => {
    await editor(page, 'HTML').fill('<p id="x">Grüße 👋</p>')
    await editor(page, 'JS').fill('document.querySelector("#x").append(" </script> ok")')
    await page.getByLabel('Dot title').fill('My dot')
    await result(page).getByText('Grüße 👋 </script> ok').waitFor()
    await saved(page)
    await page.reload()
    await result(page).getByText('Grüße 👋 </script> ok').waitFor()
    assert.equal(await page.title(), 'My dot · dotsixteen')
    // The other form of the parameter works too.
    await page.goto(page.url().replace('/#', '/?'))
    await result(page).getByText('Grüße 👋 </script> ok').waitFor()
  })

  scenario('an unfinished closing tag does not show preview code when JS is empty', async (page) => {
    const html = editor(page, 'HTML')
    const body = result(page).locator('body')
    await page.evaluate(() => performance.clearMarks('preview-painted'))
    await html.fill('<h1>Hello World</')
    await page.waitForFunction(() => performance.getEntriesByName('preview-painted').length)
    assert.equal(await body.innerText(), 'Hello World</')

    await page.evaluate(() => performance.clearMarks('patch-painted'))
    await html.fill('<h1>Hello World</h1>')
    await page.waitForFunction(() => performance.getEntriesByName('patch-painted').length)
    assert.equal(await body.innerText(), 'Hello World')

    await html.fill('<textarea>')
    const box = result(page).locator('textarea')
    await box.waitFor()
    assert.equal(await box.inputValue(), '')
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

  scenario('stays where the result was scrolled to when the JS runs again', async (page) => {
    await editor(page, 'HTML').fill('<h1>Top</h1><div style="height: 3000px"></div>')
    await editor(page, 'JS').fill('document.body.dataset.run = 1')
    const body = result(page).locator('body[data-run="1"]')
    await body.waitFor()
    await body.evaluate(() => new Promise((done) => {
      addEventListener('scroll', done)
      scrollTo(0, 1200)
    }))
    await editor(page, 'JS').fill('document.body.dataset.run = 2')
    assert.equal(await result(page).locator('body[data-run="2"]').evaluate(() => scrollY), 1200)
    // Unless it goes somewhere itself.
    await editor(page, 'JS').fill('document.body.dataset.run = 3; scrollTo(0, 500)')
    assert.equal(await result(page).locator('body[data-run="3"]').evaluate(() => scrollY), 500)
  })

  scenario('links and forms that point into the dot stay in it', async (page) => {
    await editor(page, 'HTML').fill(`<a href="#there">Go</a> <a href="">Nowhere</a> <form action="#"><button>Send</button></form>
<form><button>Plain</button></form> <dialog open><form method="dialog"><button>Close</button></form></dialog>
<div style="height: 3000px"></div><h2 id="there">There</h2>`)
    const dot = result(page)
    const scrolled = () => dot.locator('body').evaluate(() => scrollY)
    await dot.getByText('Go').click()
    await dot.locator('h2:target').waitFor()
    assert.ok(await scrolled() > 1000)
    await dot.getByText('Nowhere').click()
    assert.equal(await scrolled(), 0)
    await dot.getByRole('button', { name: 'Send' }).click()
    await dot.getByRole('button', { name: 'Plain' }).click()
    await dot.getByRole('button', { name: 'Close' }).click()
    await dot.locator('dialog:not([open])').waitFor({ state: 'attached' })
    await page.waitForTimeout(300)
    assert.equal(await dot.locator('h2').innerText(), 'There', 'still the dot')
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

  scenario('JS with imports or a top-level await runs as a module', async (page) => {
    const js = editor(page, 'JS')
    const text = result(page).locator('body')
    const lib = 'data:text/javascript,export default 41'
    await js.fill(`import n from '${lib}'\nexport const m = n + 1\nlet s = 0; for (const x of [m]) s += x\ndocument.body.append('sum ' + s)`)
    await result(page).getByText('sum 42').waitFor()
    await js.fill(`import n from '${lib}'\ndocument.body.append('half'`)
    await page.waitForTimeout(350)
    assert.equal(await text.innerText(), 'sum 42', 'half-typed, so the last result stays for a moment')
    await js.fill(`const { default: n } = await import('${lib}')\ndocument.body.append('awaited ' + n)`)
    await result(page).getByText('awaited 41').waitFor()
    await js.fill(`import n from '${lib}'\nwhile (n) {}`)
    await page.getByText('Stopped a loop').waitFor()
    await js.fill(`// import and await are only words here\nvar own = 'classic'; document.body.append(window.own)`)
    await result(page).getByText('classic').waitFor()
  })

  scenario('a dot may copy to the clipboard', async (page) => {
    // Only asks: tests share the clipboard of the system. Permissions would say "granted" even where the iframe blocks it.
    await editor(page, 'JS').fill(`document.body.append('may copy: ' + document.featurePolicy.allowsFeature('clipboard-write'))`)
    await result(page).getByText('may copy: true').waitFor({ timeout: 5000 })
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
      // Random, so that it does not compress. In lines, because axe takes minutes for one that wraps 30,000 times.
      const noise = Array.from({ length: 40 }, () => crypto.getRandomValues(new Uint8Array(30_000)).toBase64()).join('').replace(/.{80}/g, '$&\n')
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

  const fault = (page) => page.locator('h2 .error')
  const marked = (page) => page.locator('.code-gutter b')

  scenario('an endless loop is stopped, reported, and can be fixed', async (page) => {
    await editor(page, 'JS').fill('document.body.append("before"); while (true) {}')
    await page.locator('#js h2').getByText('Stopped a loop').waitFor()
    await said(page, 'JS line 1: Stopped a loop that ran too long')
    await editor(page, 'JS').fill('let s = 0; for (const n of [1, 2]) for (let i = 0; i < 100; i++) s += n; document.body.append("sum " + s)')
    await result(page).getByText('sum 300').waitFor()
    await fault(page).waitFor({ state: 'detached' })
  })

  scenario('an endless loop is reported even if the dot catches all errors', async (page) => {
    await editor(page, 'JS').fill('let a\ntry { while (true) {} } catch {}')
    await fault(page).getByText('Stopped a loop').waitFor()
    assert.equal(await marked(page).textContent(), '2')
  })

  scenario('an error is in the heading and at its line, and goes when it is fixed', async (page) => {
    const js = editor(page, 'JS')
    await js.fill('const a = 1\n\nnope()')
    await fault(page).waitFor()
    assert.equal(await page.locator('#js h2 .error').textContent(), 'Line 3: nope is not defined')
    assert.equal(await marked(page).textContent(), '3')
    await said(page, 'JS line 3: nope is not defined')
    // It moves with the code.
    await js.evaluate((a) => a.setSelectionRange(0, 0))
    await page.keyboard.press('Enter')
    assert.equal(await marked(page).textContent(), '4')
    // At once, and not after the next run.
    await js.evaluate((a) => a.setSelectionRange(a.value.length, a.value.length))
    await page.keyboard.press('Backspace')
    assert.equal(await fault(page).count(), 0)
    assert.equal(await marked(page).count(), 0)
    await js.fill('const nope = 1\nnope')
    await said(page, 'No more errors')
    assert.equal((await page.evaluate(() => window.spoken.filter((s) => s.includes('nope')))).length, 1, 'said once')
  })

  scenario('an error waits for a pause in typing', async (page) => {
    // What shows errors loads a second after the start. Before that, it knows of no typing.
    await page.locator('.keys').waitFor({ state: 'attached' })
    const js = await write(page, 'JS', '|', '')
    await page.evaluate(() => {
      window.typedAt = 0
      window.shownAfter = []
      document.addEventListener('input', () => (window.typedAt = performance.now()), true)
      new MutationObserver(() => document.querySelector('h2 .error') && window.shownAfter.push(performance.now() - window.typedAt)).observe(document.querySelector('#js h2'), { childList: true })
    })
    await js.pressSequentially('docu.x', { delay: 120 })
    await fault(page).getByText('docu is not defined').waitFor()
    assert.ok((await page.evaluate(() => Math.min(...window.shownAfter))) > 450)
  })

  scenario('finds the line of errors of every kind, in pages that load and that are written', async (page) => {
    const js = editor(page, 'JS')
    await editor(page, 'HTML').fill('<p>\n</p>')
    await editor(page, 'CSS').fill('p {\n}')
    for (const [code, line, message] of [
      ['const a = {\n  x: 1\n  y: 2 }', '3', "Unexpected identifier 'y'"],
      ['\nPromise.reject(new Error("later"))', '2', 'later'],
      ['\nfor (const a of [1]) a.b.c()', '2', "Cannot read properties of undefined (reading 'c')"],
      ['\n\nJSON.parse("{")', '3', /JSON/],
    ]) {
      await js.fill(code)
      const text = fault(page).locator('.message').getByText(message)
      await text.waitFor()
      assert.equal(await marked(page).textContent(), line, code)
      await saved(page)
      await page.reload()
      await text.waitFor()
      assert.equal(await marked(page).textContent(), line, `${code}, loaded`)
    }
  })

  scenario('an error in a script of the HTML is in that heading', async (page) => {
    await editor(page, 'HTML').fill('<script>\nzip()</script>')
    await page.locator('#html .error').getByText('zip is not defined').waitFor()
    assert.equal(await marked(page).count(), 0)
  })

  scenario('an error that a library catches and logs is in the heading', async (page) => {
    await editor(page, 'JS').fill("const mount = (setup) => { try { setup() } catch (e) { console.error(e) } }\nmount(() => nope())")
    await page.locator('#js .error').getByText('nope is not defined').waitFor()
    assert.match(await page.locator('#js .error').textContent(), /^Line 2/)
  })

  scenario('a library is there before the edit that needs it', async (page, context) => {
    let served = 0
    let open = Promise.resolve()
    const code = { 'main.js': "import './part.js'; export const name = 'main'", 'part.js': '', 'classic.js': "self.classic = 'classic'" }
    await context.route('https://cdn.test/**', async (route) => {
      await open
      await route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: code[new URL(route.request().url()).pathname.slice(1)] })
      served++
    })
    /** Until the spare page loads these, and nothing else. */
    const loads = (...links) => page.waitForFunction((links) => {
      const doc = new DOMParser().parseFromString(document.querySelector('iframe[inert][sandbox]')?.srcdoc ?? '', 'text/html')
      return [...doc.querySelectorAll('link')].map((l) => `${l.rel} ${l.href.split('/').pop()}`).sort().join() === links
    }, links.join())
    await editor(page, 'HTML').fill('<script src="https://cdn.test/classic.js"></script><p></p>')
    const js = "import { name } from 'https://cdn.test/main.js'\ndocument.querySelector('p').textContent = name + classic"
    await editor(page, 'JS').fill(js)
    await result(page).getByText('mainclassic').waitFor()
    const all = ['modulepreload main.js', 'modulepreload part.js', 'preload classic.js']
    // Also after a run that had them ahead of time itself.
    for (const mark of ['!', '?']) {
      await editor(page, 'JS').fill(`${js} + '${mark}'`)
      await result(page).getByText(`mainclassic${mark}`).waitFor()
      await loads(...all)
    }
    // Once they are there, the next edit does not wait for the network.
    let last
    do {
      last = served
      await page.waitForTimeout(200)
    } while (served !== last)
    const gate = Promise.withResolvers()
    open = gate.promise
    await editor(page, 'JS').fill(`${js} + '.'`)
    await result(page).getByText('mainclassic.').waitFor({ timeout: 3000 })
    gate.resolve()
    // One that is no longer imported is not loaded for ever.
    for (const mark of ['a', 'b']) {
      await editor(page, 'JS').fill(`document.querySelector('p').textContent = classic + '${mark}'`)
      await result(page).getByText(`classic${mark}`, { exact: true }).waitFor()
    }
    await loads('preload classic.js')
  })

  scenario('what a dot says about its libraries cannot get code into the next page', async (page) => {
    const url = 'https://cdn.test/"><script>parent.postMessage(1,"*")</script>'
    const claim = JSON.stringify([[['', url, null, '"><img>'], ['', 'javascript:1', null, ''], 7, [{}, {}, {}], ['module']], [[url + 2, 'script'], [{}, 'script'], null]]).replaceAll('</', '<\\/')
    await editor(page, 'JS').fill(`parent.postMessage({ loaded: ${claim} }, '*'); document.body.append('one')`)
    await page.waitForFunction(() => document.querySelector('iframe[inert][sandbox]')?.srcdoc.includes('cdn.test'))
    const pages = await page.evaluate(() => [...document.querySelectorAll('iframe')].map((el) => {
      const doc = new DOMParser().parseFromString(el.srcdoc, 'text/html')
      return [doc.querySelectorAll('script').length, doc.querySelectorAll('img').length]
    }))
    for (const [scripts, images] of pages) assert.ok(scripts <= 2 && !images)
  })

  scenario('the braces of a template do not show while its HTML is edited', async (page) => {
    await editor(page, 'JS').fill("const el = document.querySelector('p'); el.textContent = el.textContent.replace('{{ n }}', 7)")
    await editor(page, 'HTML').fill('<p>{{ n }} clicks</p>')
    await result(page).getByText('7 clicks').waitFor()
    const frame = await (await page.locator('iframe:not([inert])').elementHandle()).contentFrame()
    await frame.evaluate(() => new MutationObserver(() => { document.body.dataset.raw = 1 }).observe(document.querySelector('p'), { childList: true, characterData: true, subtree: true }))
    await editor(page, 'HTML').fill('<p>{{ n }} taps</p>')
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 20)))))
    assert.equal(await frame.evaluate(() => document.body.dataset.raw).catch(() => undefined), undefined)
    await result(page).getByText('7 taps').waitFor()
  })

  scenario('a click on an error goes to its line and shows all of it', async (page) => {
    const js = editor(page, 'JS')
    await js.fill(`${'// x\n'.repeat(90)}const c = document.createElement('canvas').getContext('2d')\nc.fillRect(1, 2, 3)${'\n// y'.repeat(60)}`)
    await fault(page).waitFor()
    await page.locator('.code-sheet').evaluate((e) => (e.scrollTop = 0))
    await fault(page).click()
    await settled(page)
    const all = page.locator('.error-text')
    await all.waitFor()
    await settled(page) // It has grown out of what opened it.
    assert.equal(await all.textContent(), "TypeError: Failed to execute 'fillRect' on 'CanvasRenderingContext2D': 4 arguments required, but only 3 present.")
    assert.match(await js.evaluate((a) => a.value.slice(a.selectionStart)), /^fillRect\(1/)
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'JS code')
    const [mark, text] = [await marked(page).boundingBox(), await all.boundingBox()]
    assert.ok(mark.y > 48 && mark.y + mark.height < 720, 'in view')
    assert.ok(text.y >= mark.y + mark.height - 6 && text.y < mark.y + 60, 'below the line')
    await page.keyboard.press('Escape')
    await all.waitFor({ state: 'hidden' })
  })

  scenario('a click on the number of a line shows its error there, and leaves the cursor', async (page) => {
    const js = editor(page, 'JS')
    await js.fill('const a = document.querySelector(".a")\n\na.textContent = 1\n\n\n')
    await fault(page).waitFor()
    const cursor = () => js.evaluate((a) => [document.activeElement === a, a.selectionStart])
    const before = await cursor()
    await marked(page).click()
    const all = page.locator('.error-text')
    await all.waitFor()
    await settled(page) // It has grown out of what opened it.
    assert.equal(await all.textContent(), "TypeError: Cannot set properties of null (setting 'textContent')")
    assert.deepEqual(await cursor(), before)
    const [mark, text] = [await marked(page).boundingBox(), await all.boundingBox()]
    assert.ok(text.y >= mark.y + mark.height - 6 && text.y < mark.y + 60 && text.x - mark.x < 100, 'at the number')
    assert.ok(text.width <= 384, 'as wide as a magnifier shows')
    await page.keyboard.press('Escape')
    await all.waitFor({ state: 'hidden' })
  })

  scenario('a message of the dot is only text', async (page) => {
    await editor(page, 'JS').fill('parent.postMessage({ error: ["<img src=x onerror=alert(1)>", { a: 1 }] }, "*"); parent.postMessage(null, "*")')
    await fault(page).getByText('<img src=x').waitFor()
    assert.equal(await page.locator('h2 img').count(), 0)
  })

  scenario('a dot that focuses itself does not steal focus from the editor', async (page) => {
    await editor(page, 'HTML').fill('<input autofocus id="i"><p>done</p>')
    await editor(page, 'JS').fill('i.focus()')
    await result(page).getByText('done').waitFor()
    await page.waitForTimeout(300)
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'JS code')
  })

  scenario('long code renders only the lines in view', async (page) => {
    const js = editor(page, 'JS')
    await js.focus()
    // Not fill(): Chrome's scripted typing takes seconds here, unlike a paste.
    await js.evaluate((a) => {
      a.setRangeText(Array.from({ length: 5000 }, (_, i) => `var line${i + 1} = ${i}`).join('\n'), 0, a.value.length)
      a.dispatchEvent(new InputEvent('input'))
    })
    const lines = page.locator('#js .code-lines > div')
    assert.ok(await lines.count() < 80)
    await js.press(endOfText)
    await lines.getByText('line5000').waitFor()
    const [text, caret] = await js.evaluate((a) => {
      const sheet = document.querySelector('.code-sheet').getBoundingClientRect()
      const last = a.parentElement.querySelector('.code-lines').lastElementChild.getBoundingClientRect()
      return [last.bottom <= sheet.bottom + 1 && last.top >= sheet.top, Math.round(last.bottom - a.getBoundingClientRect().bottom)]
    })
    assert.ok(text, 'the last line is in view')
    assert.equal(caret, 0, 'the painted lines sit exactly on the textarea')
  })

  scenario('skip links lead to the editor and the result', async (page) => {
    await editor(page, 'HTML').fill('<p>x</p>')
    await saved(page)
    const url = page.url()
    for (const [i, [name, place]] of [['editor', 'HTML code'], ['result', 'Result']].entries()) {
      await forget(page)
      await tapDivider(page) // The result alone, without the editors.
      assert.equal(await editor(page, 'HTML').count(), 0)
      await result(page).getByText('x').waitFor()
      await page.getByRole('button', { name: 'Skip to editor' }).focus()
      for (let n = 0; n < i; n++) await page.keyboard.press('Tab')
      const link = page.getByRole('button', { name: `Skip to ${name}` })
      assert.ok(await link.evaluate((e) => e === document.activeElement && e.checkVisibility()))
      await page.keyboard.press('Enter')
      await settled(page)
      assert.equal(await page.evaluate(() => document.activeElement.ariaLabel ?? document.activeElement.title), place)
    }
    assert.equal(page.url(), url, 'the dot stays in the address')
    // Beside the editors, the result gets the focus and they stay.
    await tapDivider(page)
    await page.getByRole('button', { name: 'Skip to result' }).focus()
    await page.keyboard.press('Enter')
    await settled(page)
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel ?? document.activeElement.title), 'Result')
    assert.ok(await editor(page, 'HTML').isVisible())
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
    assert.match(await editor(page, 'JS').evaluate((e) => e.ariaDescribedByElements.map((hint) => hint.textContent).join(' ')), /Escape, then Tab/, 'the way out is read out')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Shift+Tab')
    assert.equal(await focused(), 'CSS code')
    await page.keyboard.press('Tab')
    assert.equal(await focused(), 'JS code', 'Tab goes on')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Shift+Tab')
    assert.equal(await focused(), 'CSS code', 'and back, until something is typed')
    await page.keyboard.type('p')
    await page.keyboard.press('Tab')
    assert.equal(await focused(), 'CSS code')
    await editor(page, 'JS').click()
    await page.keyboard.press('Tab')
    assert.equal(await focused(), 'JS code', 'after a click it indents at once')
    await editor(page, 'README.md').press('Escape')
    await page.keyboard.press('Tab')
    assert.equal(await focused(), 'Resize code and result')
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'IFRAME')
  })

  scenario('a new dot is empty, with a random name that is kept in its link', async (page) => {
    const name = () => page.getByLabel('Dot title').inputValue()
    const first = await name()
    for (const pane of ['HTML', 'CSS', 'JS', 'README.md']) assert.equal(await editor(page, pane).inputValue(), '')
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

  const box = (page, name) => page.getByRole('region', { name, exact: true }).boundingBox()

  for (const [device, width, height, wide] of [['a desktop', 1440, 900, true], ['a tablet on its side', 1180, 820, true], ['a tablet', 820, 1180, false], ['a phone', 390, 844, false], ['a phone on its side', 844, 390, true]]) {
    scenario(`on ${device} the code is ${wide ? 'beside' : 'below'} the result`, async (page) => {
      const [html, css, js, res] = await Promise.all(['HTML', 'CSS', 'JS', 'Result'].map((n) => box(page, n)))
      assert.ok(html.y < css.y && css.y < js.y && html.x === js.x, 'one sheet, from top to bottom')
      if (wide) assert.ok(res.x > html.x + html.width - 1 && res.y === 0 && res.height === height)
      else assert.ok(html.y > res.y + res.height - 1 && res.x === html.x)
      const bar = await page.locator('header').boundingBox()
      if (wide) assert.ok(bar.y === 0 && Math.round(bar.y + bar.height) === Math.round(html.y) && bar.width === html.width, 'one line above the code')
      else assert.ok(Math.round(bar.y + bar.height) === height && bar.width === width, 'one line near the thumb')
      assert.equal(await page.getByRole('separator').getAttribute('aria-orientation'), wide ? 'vertical' : 'horizontal')
    }, { viewport: { width, height } })
  }

  scenario('the divider moves by mouse and keyboard, and stays there', async (page) => {
    const divider = page.getByRole('separator', { name: 'Resize code and result' })
    const at = await divider.boundingBox()
    const middle = at.x + at.width / 2
    await page.mouse.move(middle, 300)
    await page.mouse.down()
    await page.mouse.move(middle + 200, 300, { steps: 5 }) // Over the iframe.
    await page.mouse.up()
    const width = (await box(page, 'Result')).width
    assert.ok(Math.abs((await divider.boundingBox()).x - (at.x + 200)) < 3)
    await page.mouse.move(middle - 200, 300)
    assert.equal((await box(page, 'Result')).width, width, 'the drag has ended')
    await page.reload()
    assert.equal((await box(page, 'Result')).width, width)

    const value = () => divider.getAttribute('aria-valuenow').then(Number)
    await divider.press('End')
    assert.equal(await value(), 75)
    await divider.press('ArrowLeft')
    assert.equal(await value(), 70)
    await divider.press('Home')
    assert.equal(await value(), 20)
    // A window that is taller than wide has a divider of its own.
    await page.setViewportSize({ width: 600, height: 900 })
    await page.waitForFunction(() => document.querySelector('[role=separator]').ariaValueNow === '42')
    const { height } = await box(page, 'Result')
    await divider.press('ArrowDown')
    assert.ok((await box(page, 'Result')).height > height)
    await page.reload()
    assert.equal(await value(), 47)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.waitForFunction(() => document.querySelector('[role=separator]').ariaValueNow === '20')
  })

  for (const [viewport, to] of [[{ width: 1373, height: 733 }, 'left'], [{ width: 393, height: 851 }, 'down']]) scenario(`the arrow on the divider points to where the code goes, ${viewport.width}px wide`, async (page) => {
    const divider = page.getByRole('separator')
    /** By where its tip is, seen from the two other corners. */
    const points = await divider.locator('path').evaluate((path) => {
      const [first, tip, last] = [[1, 1], [7, 7], [13, 1]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(path.getScreenCTM()))
      const [x, y] = [tip.x - (first.x + last.x) / 2, tip.y - (first.y + last.y) / 2]
      return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down'
    })
    assert.equal(points, to)
    const [strip, arrow] = await divider.evaluate((e) => [e, e.querySelector('svg')].map((e) => e.getBoundingClientRect().toJSON()))
    const middle = ({ x, y, width, height }) => [x + width / 2, y + height / 2]
    assert.ok(middle(arrow).every((at, i) => Math.abs(at - middle(strip)[i]) < 0.01), 'in the middle')
    assert.ok(Number.isInteger(strip.x) && Number.isInteger(strip.y), 'on whole pixels')
    // Comes with knob.css.
    await page.waitForFunction(() => getComputedStyle(document.querySelector('[role=separator]'), '::before').cursor === 'pointer')
    assert.equal(await divider.evaluate((e) => getComputedStyle(e).cursor), to === 'left' ? 'col-resize' : 'row-resize', 'beside the arrow it is to be dragged')
  }, { viewport })

  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) scenario(`View source is at the bottom, with the logo only for a dot from a link, ${viewport.width}px wide`, async (page) => {
    const [logo, key] = [page.getByRole('button', { name: 'dotsixteen, dots' }), page.getByRole('separator', { name: 'View source' })]
    await makeDot(page, 'Mine', '<p>1</p>')
    await tapDivider(page)
    const bottom = async (place) => place.boundingBox().then((b) => viewport.height - b.y - b.height)
    assert.equal(await bottom(key), 16)
    assert.equal(await logo.isVisible(), false)
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await page.getByText('From a link').waitFor()
    await tapDivider(page)
    await key.waitFor()
    assert.deepEqual([await bottom(key), await bottom(logo)], [8, 8])
    // The dots leave both in sight, with the key to close them in place of the logo.
    const at = await logo.boundingBox()
    await openDots(page)
    assert.deepEqual(await dots(page).locator('.close').boundingBox(), at)
    assert.ok((await dots(page).boundingBox()).y === 0)
  }, { viewport })

  scenario('opening at the last editor does not cut off the first one', async (page) => {
    await editor(page, 'HTML').fill('1\n2\n3\n4\n5')
    const sheet = page.locator('.code-sheet')
    // The focus comes once the link is unpacked, which may be after the page has loaded.
    const focused = (name) => page.waitForFunction((label) => document.activeElement.ariaLabel === label, `${name} code`)
    assert.ok(await sheet.evaluate((e) => e.scrollHeight > e.clientHeight), 'it can scroll a little')
    for (const name of ['HTML', 'CSS', 'JS', 'README.md']) {
      await editor(page, name).fill(`${name === 'HTML' ? '1\n2\n3\n4\n5' : ''} `)
      await saved(page)
      await page.reload()
      await focused(name)
      assert.equal(await sheet.evaluate((e) => e.scrollTop), 0, name)
    }
    // Out of view, it is still scrolled to.
    await editor(page, 'HTML').fill('line\n'.repeat(60))
    await editor(page, 'CSS').fill('p {}')
    await saved(page)
    await page.reload()
    await focused('CSS')
    const [top, heading] = await sheet.evaluate((e) => [e.getBoundingClientRect().top, document.querySelector('#css h2').getBoundingClientRect().top])
    assert.ok(heading >= top && heading < 720, 'in view')
  }, { viewport: { width: 1440, height: 900 } })

  scenario('a tap on the divider leaves the result alone, and brings the code back', async (page) => {
    await tapDivider(page)
    assert.equal(await editor(page, 'CSS').count(), 0, 'the editors are not reachable')
    assert.ok((await box(page, 'Result')).width > 1250)
    assert.equal(await page.locator('header').isVisible(), false, 'nothing else is there')
    // Edits made meanwhile show, too.
    await page.evaluate(() => {
      const area = document.querySelector('#html textarea')
      area.value = '<p>meanwhile</p>'
      area.dispatchEvent(new InputEvent('input'))
    })
    await result(page).getByText('meanwhile').waitFor()
    await tapDivider(page)
    assert.equal(await editor(page, 'JS').count(), 1)
    assert.equal(await page.getByRole('separator').getAttribute('aria-valuenow'), '40', 'where it was')
  })

  for (const [device, viewport, wide] of [['a desktop', { width: 1280, height: 800 }, true], ['a narrow window', { width: 700, height: 600 }, true], ['a phone', { width: 390, height: 844 }, false]]) scenario(`the divider can be pulled over all of the code, and back, on ${device}`, async (page) => {
    const divider = page.getByRole('separator')
    const view = () => page.locator('main').getAttribute('data-view')
    const length = wide ? viewport.width : viewport.height
    /** Pulls to where so much of the code is left, and holds. */
    const pullTo = async (left) => {
      const { x, y, width, height } = await divider.boundingBox()
      await page.mouse.move(x + width / 2, y + height / 2)
      await page.mouse.down()
      await page.mouse.move(wide ? length * left : viewport.width / 2, wide ? viewport.height / 2 : length * (1 - left), { steps: 6 })
    }
    const drop = async () => {
      await page.mouse.up()
      await settled(page)
    }
    const start = await divider.boundingBox()
    await pullTo(0.03)
    assert.equal(await view(), 'code', 'not before it is let go')
    const { x, y } = await divider.boundingBox()
    assert.ok(wide ? x < length * 0.04 : y > length * 0.85, 'it follows the pointer')
    await drop()
    assert.equal(await view(), 'result')
    const alone = await box(page, 'Result')
    assert.ok(alone.width * alone.height > viewport.width * viewport.height * 0.95)
    // A little is no pull.
    await pullTo(0.03)
    await drop()
    assert.equal(await view(), 'result')
    await tapDivider(page)
    assert.deepEqual(await divider.boundingBox(), start, 'as it was')
    // Out of the result, the code comes along, and a short pull is enough. A tap that slips is none.
    await tapDivider(page)
    const key = await divider.boundingBox()
    assert.ok(key.x < 20, 'the key is in its corner')
    const slip = 6
    await page.mouse.move(key.x + key.width / 2, key.y + key.height / 2)
    await page.mouse.down()
    await page.mouse.move(key.x + key.width / 2 + slip, key.y + key.height / 2 - slip, { steps: 3 })
    await drop()
    assert.equal(await view(), 'result')
    await pullTo(0.3)
    assert.equal(await view(), 'code')
    await drop()
    assert.equal(await view(), 'code')
    assert.equal(await page.locator('[data-pulled]').count(), 0)
    assert.ok(await editor(page, 'HTML').isVisible())
    await page.reload()
    const now = Number(await divider.getAttribute('aria-valuenow'))
    assert.ok(now >= 20 && now <= 75, 'there is room for both')
  }, { viewport })

  scenario('the result reaches the edges', async (page) => {
    const { x, y, width } = await box(page, 'Result')
    assert.deepEqual([y, Math.round(x + width)], [0, 1280])
  })

  /** As in Safari, which has no ariaNotify. */
  const asSafari = async (context) => {
    const page = await context.newPage()
    await page.addInitScript(() => { delete Document.prototype.ariaNotify })
    return page
  }
  scenario('works without ariaNotify, also when the link is damaged', async (_, context) => {
    const page = await asSafari(context)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    for (const path of ['/', '/#dot=1broken']) {
      await page.goto('about:blank')
      await page.goto(srv.url + path)
      if (path !== '/') await page.locator('[aria-live=assertive]', { hasText: 'This link is damaged' }).waitFor({ state: 'attached' })
      await leaveClipboard(page)
      await openDots(page)
      await page.keyboard.press('Escape')
      await closed(page)
      await page.getByRole('button', { name: 'Copy link' }).click()
      await page.getByRole('dialog', { name: 'Link copied' }).waitFor()
      await page.locator('[aria-live=polite]', { hasText: 'Link copied' }).waitFor({ state: 'attached' })
    }
    assert.deepEqual(errors, [])
  })

  for (const [device, width, height] of [['a phone', 390, 844], ['a tablet', 1180, 820]]) scenario(`on ${device} no field is so small that iOS zooms in, and the bar stays above the keyboard`, async (page) => {
    await editor(page, 'HTML').fill('<p>1</p>\n'.repeat(5))
    await editor(page, 'HTML').blur() // While somebody types on a touch screen, the bar has no logo.
    await openDots(page)
    const small = await page.locator('input, textarea, select').evaluateAll((all) => all.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.ariaLabel ?? e.outerHTML))
    assert.deepEqual(small, [])
    assert.equal(await page.locator('.code-lines').first().evaluate((e) => getComputedStyle(e).fontSize), '16px', 'the colored text is under the caret')
    await page.keyboard.press('Escape')
    await closed(page)
    await editor(page, 'HTML').focus()
    const bottom = () => page.locator('header').evaluate((e) => Math.round(e.getBoundingClientRect().bottom))
    await keyboard(page, 330)
    assert.equal(await bottom(), height - 330)
    assert.ok(await page.locator('.keys').isVisible())
    await keyboard(page, 0)
    await page.locator('.keys').waitFor({ state: 'hidden' })
    assert.equal(await bottom(), width > height ? 64 : height)
  }, { viewport: { width, height }, hasTouch: true, isMobile: true })

  scenario('the browser makes room for a keyboard, also when the device is turned', async (page) => {
    assert.match(await page.locator('meta[name=viewport]').getAttribute('content'), /interactive-widget=resizes-content/)
    const keys = page.locator('.keys')
    await keys.waitFor({ state: 'attached' })
    const turn = async (width, height) => {
      await page.setViewportSize({ width, height })
      // Until the page has heard of it. Else it may only see the size after this one.
      await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height])
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
      await keys.waitFor()
    }
    await editor(page, 'HTML').focus()
    await turn(820, 850)
    await turn(1180, 420)
    await turn(1180, 820)
    await turn(820, 1180)
    await editor(page, 'HTML').blur()
    await keys.waitFor({ state: 'hidden' })
  }, { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true })

  scenario('a tap into the code brings the symbols, whatever the browser says about its height', async (page) => {
    const keys = page.locator('.keys')
    await keys.waitFor({ state: 'attached' })
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'BODY', 'no editor has the focus before a tap')
    assert.equal(await keys.isVisible(), false)
    await editor(page, 'JS').tap()
    await keys.waitFor()
    assert.ok(await keys.getByRole('button', { name: 'Opening parenthesis' }).isVisible())
    await press(page, 'Hide the keyboard')
    await keys.waitFor({ state: 'hidden' })
    assert.ok(await page.getByLabel('Dot title').isVisible())
  }, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  scenario('a keyboard does not put the result beside the code', async (page) => {
    const above = () => page.evaluate(() => document.querySelector('#result').getBoundingClientRect().bottom <= document.querySelector('.sheet').getBoundingClientRect().top)
    await editor(page, 'JS').focus()
    // At once: the help for keyboards is not loaded yet.
    await page.setViewportSize({ width: 695, height: 640 })
    await page.locator('.keys').waitFor()
    assert.ok(await above())
    await page.setViewportSize({ width: 927, height: 390 })
    await page.waitForFunction(() => document.querySelector('[data-wide]'))
    await page.setViewportSize({ width: 695, height: 640 })
    await page.waitForFunction(() => !document.querySelector('[data-wide]'))
    assert.ok(await above(), 'turned there and back')
    await page.setViewportSize({ width: 695, height: 927 })
    await editor(page, 'JS').blur()
    await page.locator('.keys').waitFor({ state: 'hidden' })
    assert.ok(await above())
  }, { viewport: { width: 695, height: 927 }, hasTouch: true, isMobile: true })

  for (const [width, height] of [[390, 844], [700, 600], [1024, 768], [1280, 720]]) scenario(`at ${width} by ${height} the name has room`, async (page) => {
    await page.getByLabel('Dot title').fill('Brave otter')
    await editor(page, 'HTML').fill('<p>1</p>')
    await saved(page)
    assert.ok(await page.locator('.title').evaluate((e) => e.scrollWidth <= e.clientWidth))
  }, { viewport: { width, height } })

  scenario('a smaller window is no keyboard', async (page) => {
    await editor(page, 'HTML').focus()
    await page.locator('.keys').waitFor({ state: 'attached' })
    await page.setViewportSize({ width: 1280, height: 400 })
    await settled(page)
    assert.equal(await page.locator('.keys').isVisible(), false)
  })

  scenario('works with extensions that take all that is added for an element', async (_, context) => {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    // Seen on an iPad: "undefined is not an object (evaluating 'element.nodeName.toLowerCase')".
    await page.addInitScript(() => {
      const names = ['append', 'prepend', 'replaceChildren', 'before', 'after', 'replaceWith', 'appendChild', 'insertBefore']
      for (const proto of [Element.prototype, Node.prototype]) for (const name of names) {
        const native = Object.hasOwn(proto, name) && proto[name]
        if (native) proto[name] = function (...added) {
          for (const element of name === 'insertBefore' ? [added[0]] : added) element.nodeName.toLowerCase()
          return native.apply(this, added)
        }
      }
    })
    await page.goto(srv.url)
    await leaveClipboard(page)
    await page.locator('.keys').waitFor({ state: 'attached' })
    await editor(page, 'HTML').fill('<p>otter</p>')
    await saved(page)
    await openDots(page)
    await page.getByRole('combobox', { name: 'Search dots' }).fill('ott')
    await dots(page).getByRole('option').first().waitFor()
    await page.keyboard.press('Escape')
    await closed(page)
    await page.getByRole('button', { name: 'Copy link' }).click()
    await page.getByRole('dialog', { name: 'Link copied' }).waitFor()
    await page.keyboard.press('Escape')
    await editor(page, 'CSS').focus()
    await completing(editor(page, 'CSS'))
    await page.keyboard.type('a { col')
    await page.getByRole('option').first().waitFor()
    assert.deepEqual(errors, [])
  })

  scenario('says it when a menu cannot open', async (page, context) => {
    await context.route('**/assets/palette*', (route) => route.abort())
    await page.reload()
    await page.getByRole('button', { name: 'dotsixteen, dots' }).click()
    await page.getByText('Not opened').waitFor()
  })

  scenario('copies in the very moment of the click, as Safari wants it', async (page) => {
    await editor(page, 'HTML').fill('<p>not saved yet</p>')
    // Both steps in one task: nothing may be waited for first.
    const link = await page.evaluate(async () => {
      let item
      navigator.clipboard.write = async ([i]) => { item = i }
      document.querySelector('.copy').click()
      return item && (await (await item.getType('text/plain')).text())
    })
    assert.equal(link.split('&steps=')[0], page.url())
    await page.reload()
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>not saved yet</p>', 'the link has the last edit')
  })

  scenario('undo covers the whole dot, by key and by knob', async (page) => {
    const [css, js] = [editor(page, 'CSS'), editor(page, 'JS')]
    const knob = time(page)
    const at = () => knob.getAttribute('aria-valuetext')
    await page.waitForFunction(() => document.querySelector('.knob').ariaValueText === '0 of 0 steps')
    await js.fill('//one')
    await page.keyboard.type(' two')
    await css.fill('p {}')
    const all = Number((await at()).split(' ')[0])
    assert.equal(await at(), `${all} of ${all} steps`)
    await page.keyboard.press('ControlOrMeta+z')
    assert.equal(await css.inputValue(), '')
    await page.keyboard.press('ControlOrMeta+z')
    assert.equal(await js.inputValue(), '//one ', 'the last change was in the other editor')
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'JS code', 'and the focus follows it')
    assert.equal((await page.evaluate(() => window.spoken)).at(-1), 'Undone in JS: two removed')
    assert.equal(await at(), `${all - 2} of ${all} steps`)
    await knob.click()
    assert.equal(await js.inputValue(), '//one')
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'JS code', 'a click leaves the caret in the editor')
    // A pull to the left goes back as far as it is long, and stops at the start.
    const { x, y, width, height } = await knob.boundingBox()
    const drag = async (by) => {
      await page.mouse.move(x + width / 2, y + height / 2)
      await page.mouse.down()
      await page.mouse.move(x + width / 2 + by, y + height / 2, { steps: 4 })
      await page.mouse.up()
    }
    await drag(-200)
    assert.deepEqual([await js.inputValue(), await css.inputValue(), await at()], ['', '', `0 of ${all} steps`])
    await drag(200)
    assert.deepEqual([await js.inputValue(), await css.inputValue(), await at()], ['//one two', 'p {}', `${all} of ${all} steps`])
    await knob.focus()
    await page.keyboard.press('ArrowLeft')
    assert.equal(await css.inputValue(), '')
    assert.equal((await page.evaluate(() => window.spoken)).at(-1), 'Undone in CSS: p {} removed')
  })

  describe('replay', () => {
    const code = (page) => page.locator('.code textarea').evaluateAll((all) => all.map((a) => a.value))
    const at = (page) => time(page).getAttribute('aria-valuetext')
    const play = (page) => page.getByRole('button', { name: /^(Replay|Pause|Resume)$/ })
    const over = (page) => page.getByRole('button', { name: 'Replay', exact: true }).waitFor()
    /** Until the code is another one than at the start or the end. */
    const midway = (page, field, text) => page.waitForFunction(([f, t]) => { const { value } = document.querySelector(`#${f} textarea`); return value.includes(t) && value.length < window.full[f] && document.querySelector('.play').ariaLabel === 'Pause' }, [field, text])
    const typed = async (page, texts) => {
      for (const [name, text] of Object.entries(texts)) {
        await editor(page, name).focus()
        for (const word of text.split(/(?<= )/)) await editor(page, name).evaluate((a, word) => { a.setRangeText(word, a.value.length, a.value.length, 'end'); a.dispatchEvent(new InputEvent('input')) }, word)
      }
      await saved(page)
      await page.waitForFunction(() => document.querySelector('.play').ariaDisabled === 'false')
      // To tell the code that is typed again from the one before the replay has begun.
      await page.evaluate(() => { window.full = Object.fromEntries(['html', 'css', 'js'].map((f) => [f, document.querySelector(`#${f} textarea`).value.length])) })
      return code(page)
    }

    scenario('types the dot again, in the code and the result, and saves nothing of it', async (page) => {
      assert.equal(await play(page).getAttribute('aria-disabled'), 'true', 'nothing to replay yet')
      const end = await typed(page, { HTML: '<b>one two</b> <i>three</i>', CSS: 'b { color: red }' })
      const [url, steps] = [page.url(), await at(page)]
      await page.evaluate(() => {
        window.seen = new Set()
        document.querySelector('#html textarea').addEventListener('input', (e) => window.seen.add(e.target.value))
      })
      await play(page).click()
      await midway(page, 'html', 'one')
      await result(page).getByText('one').waitFor()
      assert.equal(await result(page).getByText('three').count(), 0)
      assert.equal(page.url(), url)
      assert.equal(await page.locator('.readout').getAttribute('data-on'), '', 'the display counts')
      await over(page)
      const seen = await page.evaluate(() => [...window.seen])
      assert.ok(seen.includes(''), 'from the start')
      assert.ok(seen.length > 8, `letter by letter: ${seen.length}`)
      assert.deepEqual([await code(page), await at(page), page.url()], [end, steps, url])
      await result(page).getByText('three').waitFor()
      assert.equal(await result(page).locator('b').evaluate((e) => getComputedStyle(e).color), 'rgb(255, 0, 0)')
    })

    scenario('Escape and a click into the code go back, and the editors take text again', async (page) => {
      const end = await typed(page, { HTML: '<b>one two three four five six</b>' })
      const steps = await at(page)
      await play(page).click()
      await midway(page, 'html', 'one')
      assert.equal(await editor(page, 'HTML').evaluate((a) => a.readOnly), true)
      await page.keyboard.press('Escape')
      await over(page)
      assert.deepEqual([await code(page), await at(page)], [end, steps])
      await result(page).getByText('six').waitFor()
      await play(page).click()
      await midway(page, 'html', 'one')
      await editor(page, 'HTML').click()
      await over(page)
      assert.deepEqual([await code(page), await at(page)], [end, steps])
      await page.keyboard.press(endOfText)
      await page.keyboard.type('!')
      assert.equal((await code(page))[0], `${end[0]}!`)
      await saved(page)
    })

    scenario('the knob takes over, and that is an undo', async (page) => {
      const end = await typed(page, { HTML: '<b>one two three four five six seven</b>' })
      await play(page).click()
      await midway(page, 'html', 'three')
      await time(page).focus()
      await page.keyboard.press('ArrowLeft')
      await over(page)
      const [now, all] = (await at(page)).match(/\d+/g).map(Number)
      assert.ok(now > 0 && now < 5 && all === 7, `${now} of ${all}`)
      const [html] = await code(page)
      assert.equal(html, end[0].split(/(?<= )/).slice(0, now).join(''))
      await saved(page)
      // From there it plays on.
      await play(page).click()
      await over(page)
      assert.deepEqual([await code(page), await at(page)], [end, '7 of 7 steps'])
      await saved(page)
      await page.locator('.readout').waitFor({ state: 'hidden' })
    })

    /** The knob from now on: when, and its angle. */
    const watchKnob = (page) => page.evaluate(() => {
      const knob = document.querySelector('.bar .knob')
      window.turns = []
      window.drives = []
      const animate = knob.animate
      knob.animate = function (frames, options) {
        window.drives.push(frames.map(({ offset, rotate }) => [offset * options.duration, parseFloat(rotate)]))
        return animate.call(this, frames, options)
      }
      const look = () => {
        window.turns.push([document.timeline.currentTime, parseFloat(getComputedStyle(knob, '::before').rotate) || 0, 'driven' in knob.dataset])
        requestAnimationFrame(look)
      }
      look()
    })
    /** Degrees per millisecond over each 100 ms while it turns by itself, and where it was before and after. */
    const speeds = async (page) => {
      await page.waitForFunction(() => window.turns.some((t) => t[2]) && !window.turns.at(-1)[2])
      await page.waitForTimeout(400) // A spring would show now.
      const turns = await page.evaluate(() => window.turns)
      const [first, last] = [turns.findIndex((t) => t[2]), turns.findLastIndex((t) => t[2])]
      const all = []
      let from = turns[first]
      for (const turn of turns.slice(first, last + 1)) if (turn[0] - from[0] >= 100) {
        all.push((turn[1] - from[1]) / (turn[0] - from[0]))
        from = turn
      }
      return { all, top: Math.max(...all), before: turns[last][1], after: turns.at(-1)[1] }
    }
    /** From rest, or to it. As it was planned, because a busy machine shows too few pictures of that. */
    const isGentle = (page, which) => page.evaluate((which) => {
      const speeds = window.drives.at(which).slice(0, 33).map(([time, angle], i, all) => i && (angle - all[i - 1][1]) / (time - all[i - 1][0])).slice(1)
      if (which) speeds.reverse()
      return speeds[0] < Math.max(...speeds) / 20 && speeds.every((v, i) => !i || v >= speeds[i - 1] - 1e-6)
    }, which)

    scenario('the knob turns evenly, and starts and stops gently', async (page) => {
      await typed(page, { HTML: '<b>one two three four five six seven eight</b>' })
      await watchKnob(page)
      await play(page).click()
      await over(page)
      const { all, top, before, after } = await speeds(page)
      assert.ok(all.every((v) => v > -0.001), `never back: ${all}`)
      assert.ok(await isGentle(page, 0), 'starts gently')
      assert.ok(await isGentle(page, -1), 'stops gently')
      const middle = all.slice(10, -11)
      assert.ok(middle.length > 2 && Math.min(...middle) > top * 0.7, `evenly, also between steps: ${all}`)
      assert.ok(Math.abs(after - before) < 2, `stays where it came to rest: ${before} ${after}`)
    })

    scenario('the knob slows down for a pause, and can be turned by hand on the way', async (page) => {
      await typed(page, { HTML: '<b>one two three four five six seven eight</b>' })
      await watchKnob(page)
      await play(page).click()
      await midway(page, 'html', 'two')
      await play(page).click()
      const { before, after } = await speeds(page)
      assert.ok(await isGentle(page, -1), 'stops gently')
      assert.ok(Math.abs(after - before) < 2)
      await play(page).click()
      await midway(page, 'html', 'four')
      await time(page).focus()
      await page.evaluate(() => (window.turns = []))
      await page.keyboard.press('ArrowLeft')
      await over(page)
      await page.waitForTimeout(500)
      const angles = await page.evaluate(() => window.turns.map((t) => t[1]))
      assert.ok(Math.max(...angles) - Math.min(...angles) < 50, `a notch from where it is, and no spin: ${angles}`)
      assert.ok(angles.at(-1) < angles[0], `back: ${angles}`)
    })

    scenario('leaving in the middle of it loses neither the dot nor its steps', async (page) => {
      const end = await typed(page, { HTML: '<b>one two three four five six</b>' })
      const steps = await at(page)
      await play(page).click()
      await midway(page, 'html', 'two')
      await page.reload()
      await page.waitForFunction(() => document.querySelector('.play').ariaDisabled === 'false')
      assert.deepEqual([await code(page), await at(page)], [end, steps])
    })

    scenario('scripts run on the way, but what acts on the outside world only at the end', async (page) => {
      let alerts = 0
      page.on('dialog', (d) => (alerts++, d.accept()))
      await typed(page, { JS: 'document.body.append("ran "); let a; let b; let c; alert("hi"); let d; let e; let f;' })
      await result(page).getByText('ran').waitFor()
      await page.waitForTimeout(700)
      alerts = 0
      await play(page).click()
      await midway(page, 'js', 'let c')
      await result(page).getByText('ran').waitFor()
      await midway(page, 'js', 'let d') // After the alert. The last word is there for a frame or two only, which a busy computer misses.
      assert.equal(alerts, 0)
      await over(page)
      await page.waitForTimeout(700)
      assert.equal(alerts, 1)
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.readout')).visibility === 'hidden') // Else axe sees it fade.
    })

    scenario('modules run on the way, and errors only show at the end', async (page) => {
      await typed(page, { JS: 'await 0; document.body.append("ran "); let a; let b; let c; let d; oops() ' })
      const error = page.getByRole('button', { name: /oops/ })
      await error.waitFor()
      await page.evaluate(() => (window.spoken.length = 0))
      await play(page).click()
      await midway(page, 'js', 'let b')
      await result(page).getByText('ran').waitFor()
      await play(page).click()
      await page.waitForTimeout(700)
      assert.equal(await error.count(), 0)
      await play(page).click()
      await over(page)
      await error.waitFor()
      await page.waitForTimeout(1500) // It is back before the dot has run again.
      assert.deepEqual((await spoken(page)).filter((s) => /^JS|errors/.test(s)), [], 'the same error is no news')
    })

    scenario('what is one step to undo is one step here', async (page) => {
      await typed(page, { HTML: '<b>one</b><i>two</i> ', CSS: 'b{color:red}i{color:blue}' })
      await run(page, 'format')
      await said(page, 'Formatted HTML, CSS')
      const [end, steps] = [await code(page), await at(page)]
      const all = Number(steps.split(' ')[0])
      await page.evaluate(() => {
        window.half = 0
        const [html, css] = ['html', 'css'].map((f) => document.querySelector(`#${f} textarea`))
        const check = () => { if (window.formatted && (html.value === window.formatted[0]) !== (css.value === window.formatted[1])) window.half++ }
        ;(function frame() { check(); requestAnimationFrame(frame) })()
      })
      await play(page).click()
      await said(page, `Replaying ${all} steps`)
      await midway(page, 'css', 'b{')
      await page.evaluate((end) => (window.formatted = end), end)
      await over(page)
      assert.deepEqual([await code(page), await at(page), await page.evaluate(() => window.half)], [end, steps, 0])
      await time(page).focus()
      await page.keyboard.press('ArrowLeft')
      assert.deepEqual((await code(page)).slice(0, 2), ['<b>one</b><i>two</i> ', 'b{color:red}i{color:blue}'])
      assert.equal(await at(page), `${all - 1} of ${all} steps`)
    })

    scenario('from the search, also in a narrow window, and the dots end it', async (page) => {
      const end = await typed(page, { CSS: 'p { } b { } i { } u { }' })
      assert.equal(await play(page).isVisible(), false)
      await run(page, 'replay')
      await midway(page, 'css', 'p {')
      assert.equal(await play(page).isVisible(), true, 'to pause it')
      await openDots(page)
      assert.deepEqual(await code(page), end)
      await page.keyboard.press('Escape')
      await closed(page)
      await page.locator('.readout:not([data-on])').waitFor({ state: 'attached' }) // Else it fades while axe looks.
    }, { viewport: { width: 320, height: 600 } })
  })

  describe('a link brings the steps', () => {
    const at = (page) => time(page).getAttribute('aria-valuetext')
    const play = (page) => page.getByRole('button', { name: 'Replay', exact: true })
    const playable = (page) => page.waitForFunction(() => document.querySelector('.play').ariaDisabled === 'false')
    /** Makes a legacy `#dot=…&steps=…` link (which older versions created) and opens it as somebody else. */
    const received = async (page, fn, open = true) => {
      await page.getByLabel('Dot title').fill('Shared')
      for (const html of ['<p>first</p>', '<p>second</p>', '<p>last</p>']) await editor(page, 'HTML').fill(html)
      await saved(page)
      await playable(page)
      // Pack the saved steps the same way older shared links did, to verify backwards-compatible playback.
      const { encodeSteps } = await import('../packages/dot/src/steps.ts')
      const steps = encodeSteps({
        texts: { html: '<p>last</p>', css: '', js: '', md: '' },
        done: [
          { field: 'html', at: 0, del: '', ins: '<p>first</p>', before: [0, 0], after: [12, 12] },
          { field: 'html', at: 0, del: '<p>first</p>', ins: '<p>second</p>', before: [12, 12], after: [13, 13] },
          { field: 'html', at: 0, del: '<p>second</p>', ins: '<p>last</p>', before: [13, 13], after: [11, 11] },
        ],
        undone: [],
      })
      const link = `${page.url()}&steps=${steps}`
      assert.match(link, /#dot=1[\w-]+&steps=1[\w-]+$/)
      const stranger = await newStranger()
      try {
        const other = await stranger.newPage()
        await other.addInitScript(() => { window.spoken = []; Document.prototype.ariaNotify = (message) => window.spoken.push(message) })
        await other.goto(link)
        await playable(other)
        if (!open) await tapDivider(other) // The result alone.
        await fn(other, link)
      } finally {
        await stranger.close()
      }
    }
    const watch = (page) => page.evaluate(() => {
      window.seen = []
      document.querySelector('#html textarea').addEventListener('input', (e) => window.seen.push(e.target.value))
    })

    scenario('plays the steps of someone else, which are not there to undo', (page) => received(page, async (other, link) => {
      assert.equal(await at(other), '0 of 0 steps')
      await watch(other)
      await run(other, 'replay')
      await said(other, 'Replay finished')
      const seen = await other.evaluate(() => window.seen)
      for (const text of ['', '<p>first</p>', '<p>second</p>', '<p>last</p>']) assert.ok(seen.includes(text), `${text} in ${seen}`)
      assert.deepEqual([await editor(other, 'HTML').inputValue(), await at(other), other.url()], ['<p>last</p>', '0 of 0 steps', link])
      // Ended by the knob, it goes back to the end too.
      await run(other, 'replay')
      await other.waitForFunction(() => document.querySelector('.play').ariaLabel === 'Pause')
      await time(other).focus()
      await other.keyboard.press('ArrowLeft')
      await play(other).waitFor()
      assert.deepEqual([await editor(other, 'HTML').inputValue(), await at(other)], ['<p>last</p>', '0 of 0 steps'])
      // Copying the link as it is keeps them, also after a reload.
      await catchCopies(other)
      await other.getByRole('button', { name: 'Copy link' }).click()
      await other.waitForFunction(() => window.copied)
      assert.equal(await other.evaluate(() => window.copied), link)
      await other.getByText('They can also replay it').waitFor()
      await other.reload()
      await playable(other)
    }))

    scenario('the first edit begins steps of one\'s own', (page) => received(page, async (other) => {
      await editor(other, 'HTML').fill('<p>mine</p>')
      assert.equal(await at(other), '1 of 1 steps')
      await saved(other)
      assert.ok(!other.url().includes('steps'))
      await watch(other)
      await run(other, 'replay')
      await said(other, 'Replaying 1 step')
      await said(other, 'Replay finished')
      const seen = await other.evaluate(() => window.seen)
      assert.ok(seen.includes('<p>last</p>') && !seen.some((text) => /first|second/.test(text)), String(seen))
      await other.reload()
      await other.waitForFunction(() => document.querySelector('.knob').ariaValueText === '1 of 1 steps')
      await other.keyboard.press('ControlOrMeta+z')
      assert.equal(await editor(other, 'HTML').inputValue(), '<p>last</p>')
    }))

    scenario('a fork has none of them', (page) => received(page, async (other) => {
      await run(other, 'fork')
      await said(other, 'Forked: this is now Shared 2')
      await saved(other)
      assert.ok(!other.url().includes('steps'))
      assert.equal(await play(other).getAttribute('aria-disabled'), 'true')
      await other.reload()
      await other.waitForFunction(() => document.querySelector('.knob')?.ariaValueText === '0 of 0 steps')
      await other.waitForTimeout(500)
      assert.equal(await play(other).getAttribute('aria-disabled'), 'true')
    }))

    scenario('beside the way to the code there is a key for the replay, which opens the code', (page) => received(page, async (other, link) => {
      const [source, key] = [other.getByRole('separator', { name: 'View source' }), play(other)]
      const [a, b] = [await source.boundingBox(), await key.boundingBox()]
      assert.ok(b.x >= a.x + a.width && Math.abs(b.y + b.height / 2 - a.y - a.height / 2) < 4, `side by side: ${JSON.stringify([a, b])}`)
      await accessible(other, 'with a replay')
      await other.setViewportSize({ width: 320, height: 600 })
      const [small, next] = [await source.boundingBox(), await key.boundingBox()]
      assert.ok(next.x >= small.x + small.width && next.x + next.width <= 320, `also on a phone: ${JSON.stringify([small, next])}`)
      await other.setViewportSize({ width: 390, height: 700 })
      await key.click()
      await editor(other, 'HTML').waitFor()
      await said(other, 'Replay finished')
      assert.ok(await key.isVisible() && await editor(other, 'HTML').isVisible(), 'the code stays open')
      await other.goto('about:blank')
      await other.goto(link.split('&')[0])
      await editor(other, 'HTML').waitFor()
      await tapDivider(other)
      await source.waitFor()
      await other.waitForTimeout(1500)
      assert.ok(!(await key.isVisible()), 'only if there is one')
    }, false))

    scenario('the result alone has a key for the replay too, once there is something to replay', async (page) => {
      const source = page.getByRole('separator', { name: 'View source' })
      await tapDivider(page)
      await source.waitFor()
      assert.ok(!(await play(page).isVisible()), 'an empty dot has none')
      await tapDivider(page)
      await editor(page, 'HTML').fill('<p>1</p>')
      await playable(page)
      for (const [width, height] of [[1100, 640], [390, 700], [320, 600]]) {
        await page.setViewportSize({ width, height })
        await tapDivider(page)
        await source.waitFor()
        await settled(page)
        const [a, b] = [await source.boundingBox(), await play(page).boundingBox()]
        assert.ok(Math.abs(a.y - b.y) < 2 && (a.x + a.width < b.x || b.x + b.width < a.x) && b.x >= 0 && b.x + b.width <= width, `side by side at ${width}: ${JSON.stringify([a, b])}`)
        await accessible(page, `at ${width}`)
        await play(page).click()
        await editor(page, 'HTML').waitFor()
        await said(page, 'Replay finished')
        assert.ok(await editor(page, 'HTML').isVisible())
      }
    })

    scenario('damaged steps do no harm to the dot', (page) => received(page, async (other, link) => {
      await other.goto('about:blank')
      await other.goto(link.slice(0, -4))
      await result(other).getByText('last').waitFor()
      await other.waitForTimeout(1500)
      assert.equal(await play(other).getAttribute('aria-disabled'), 'true')
      assert.equal(await editor(other, 'HTML').inputValue(), '<p>last</p>')
    }))
  })

  /** Where a text is painted in an editor. */
  scenario('the display shows what undo did, longer than the save, until the next edit or for a while', async (page) => {
    const js = editor(page, 'JS')
    const status = page.locator('.status')
    await js.fill('//one')
    await page.keyboard.type(' two')
    const { height } = await page.locator('.bar').boundingBox()
    await page.keyboard.press('ControlOrMeta+z')
    await status.getByText('Undone in JS: two removed', { exact: true }).waitFor()
    await saved(page)
    await page.waitForTimeout(400)
    assert.equal(await status.textContent(), 'Undone in JS: two removed')
    assert.equal((await page.locator('.bar').boundingBox()).height, height, 'moves nothing')
    await accessible(page)
    await page.keyboard.type('x')
    await status.waitFor({ state: 'hidden' })
    await page.keyboard.press('ControlOrMeta+z')
    await status.waitFor()
    await status.waitFor({ state: 'hidden', timeout: 10_000 })
  })

  const painted = (page, id, text) => page.locator(`#${id} .code-lines .number`, { hasText: text }).first().boundingBox()

  scenario('a number that is clicked goes on a knob, and a turn is one step to undo', async (page) => {
    const css = editor(page, 'CSS')
    await css.fill('p {\n  margin: -5px 10px;\n  opacity: 0.5;\n  color: #123;\n}')
    await editor(page, 'HTML').fill('<p>x</p>')
    await result(page).getByText('x').waitFor()
    await time(page).and(page.locator('[aria-valuetext]')).waitFor() // Loaded.
    const click = async (text) => {
      const { x, y, width, height } = await painted(page, 'css', text)
      await page.mouse.click(x + width / 2, y + height / 2)
    }
    const knob = page.locator('.patch .knob')
    const drag = async (by) => {
      await settled(page) // It pops up.
      await slide(page, knob, 0, -by)
    }
    await click('10px')
    assert.equal(await knob.getAttribute('aria-label'), 'margin, on the knob')
    await drag(80)
    assert.match(await css.inputValue(), /margin: -5px 30px;/, 'the unit stays')
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.readout')).visibility === 'visible')
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.readout')).visibility === 'hidden')
    // The mark lies on the number, and the knob at the end of the line.
    const [mark, number] = [await page.locator('.value b').boundingBox(), await painted(page, 'css', '30px')]
    assert.ok(Math.abs(mark.x - number.x) < 1.5 && Math.abs(mark.y + mark.height / 2 - number.y - number.height / 2) < 2, JSON.stringify([mark, number]))
    const at = await knob.boundingBox()
    assert.ok(Math.abs(at.y + at.height / 2 - mark.y - mark.height / 2) < 2 && at.x > mark.x + mark.width, 'beside it')
    await page.keyboard.press('ControlOrMeta+z')
    assert.match(await css.inputValue(), /margin: -5px 10px;/, 'one step')
    assert.equal(await knob.isVisible(), false, 'any other change takes the knob away')
    await click('-5px')
    await drag(-8)
    assert.match(await css.inputValue(), /margin: -7px 10px;/, 'with its sign')
    await click('0.5')
    await drag(16)
    assert.match(await css.inputValue(), /opacity: 0.7;/, 'in twentieths')
    // By keyboard, on the knob and in the editor.
    await knob.focus()
    await page.keyboard.press('ArrowUp')
    assert.equal(await knob.getAttribute('aria-valuenow'), '0.75')
    await css.evaluate((a) => (a.focus(), a.setSelectionRange(a.value.indexOf('7px'), a.value.indexOf('7px'))))
    await page.keyboard.press('Alt+ArrowUp')
    assert.match(await css.inputValue(), /margin: -6px 10px;/)
    assert.equal((await page.evaluate(() => window.spoken)).at(-1), 'margin -6px')
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'CSS code')
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.readout')).visibility === 'hidden') // Else axe sees it fade.
    await accessible(page)
    // A click on anything else is a click.
    await css.click({ position: { x: 60, y: 10 } })
    assert.equal(await knob.isVisible(), false)
  })

  /** Puts a value of the CSS on the knob by a click. */
  const onKnob = async (page, text) => {
    const { x, y, width, height } = await page.locator('#css .code-lines :is(.number, .color)', { hasText: text }).first().boundingBox()
    await page.mouse.click(x + width / 2, y + height / 2)
    await settled(page)
    const knob = page.locator('.patch .knob')
    const box = await knob.boundingBox()
    return { knob, middle: [box.x + box.width / 2, box.y + box.height / 2] }
  }
  const angles = (page) => page.locator('.patch').evaluate((e) => ['--start', '--at'].map((name) => Math.round(parseFloat(e.style.getPropertyValue(name)))))

  scenario('a knob turns in a circle too, and quick moves take bigger steps', async (page) => {
    const css = editor(page, 'CSS')
    await css.fill('p {\n  width: 240px;\n  rotate: 10deg;\n}')
    await time(page).and(page.locator('[aria-valuetext]')).waitFor() // Loaded.
    const value = async (name) => Number((await css.inputValue()).match(new RegExp(`${name}: (-?[\\d.]+)`))[1])
    const { knob, middle } = await onKnob(page, '240px')
    await circle(page, middle, 360)
    assert.ok(Math.abs(await value('width') - 270) <= 1, `30 steps a turn: ${await value('width')}`)
    await circle(page, middle, -360)
    assert.ok(Math.abs(await value('width') - 240) <= 2, 'and back')
    await css.fill('p {\n  width: 240px;\n  rotate: 10deg;\n}')
    await onKnob(page, '240px')
    await page.mouse.move(...middle)
    await page.mouse.down()
    await page.mouse.move(middle[0] + 80, middle[1], { steps: 4 })
    await page.mouse.up()
    assert.ok(await value('width') > 280, `faster than slid: ${await value('width')}`)
    const { middle: other } = await onKnob(page, '10deg')
    assert.deepEqual(await angles(page), [10, 10], 'it points where the value does')
    await circle(page, other, 90)
    assert.ok(Math.abs(await value('rotate') - 100) <= 2, `as far as the hand: ${await value('rotate')}`)
    assert.equal((await angles(page))[0], 10, 'the mark stays at the first value')
    // So does the time.
    const box = await time(page).boundingBox()
    await circle(page, [box.x + box.width / 2, box.y + 14], -360, 12)
    assert.equal(await css.inputValue(), '')
    assert.equal(await knob.isVisible(), false)
  })

  scenario('values have ends, a click is a step, and Escape takes a turn back', async (page) => {
    const css = editor(page, 'CSS')
    const text = 'p {\n  opacity: 0.9;\n  gap: 2px;\n  margin: 1px;\n}'
    await css.fill(text)
    await time(page).and(page.locator('[aria-valuetext]')).waitFor() // Loaded.
    const steps = async () => Number((await time(page).getAttribute('aria-valuetext')).split(' ')[0])
    const start = await steps()
    const { knob, middle } = await onKnob(page, '0.9')
    assert.deepEqual(await knob.evaluate((e) => [e.ariaValueMin, e.ariaValueMax]), ['0', '1'])
    await slide(page, knob, 40, 0)
    assert.match(await css.inputValue(), /opacity: 1.0;/)
    assert.deepEqual(await angles(page), [108, 135])
    await slide(page, knob, 0, 120)
    assert.match(await css.inputValue(), /opacity: 0;/)
    // Back to where this drag began, and not before it. The knob stays, and nothing is to undo.
    const before = await steps()
    await slide(page, knob, 40, 0, async () => {
      assert.match(await css.inputValue(), /opacity: 0.5/)
      await page.keyboard.press('Escape')
      assert.match(await css.inputValue(), /opacity: 0;/)
    })
    assert.equal(await steps(), before)
    assert.match(await css.inputValue(), /opacity: 0;/, 'letting go after that is no click')
    for (const side of [10, 10, 10, -10]) await page.mouse.click(middle[0] + side, middle[1])
    assert.match(await css.inputValue(), /opacity: 0.10?;/)
    await accessible(page, 'with the mark')
    await page.keyboard.press('ControlOrMeta+z')
    while (await steps() > start) await time(page).click()
    assert.equal(await css.inputValue(), text)
    for (const [value, by, after] of [['2px', -20, /gap: 0px/], ['1px', -20, /margin: -4px/]]) {
      await slide(page, (await onKnob(page, value)).knob, by, 0)
      assert.match(await css.inputValue(), after)
    }
  })

  scenario('from the knob, the keys lead back to the code', async (page) => {
    const css = editor(page, 'CSS')
    await css.fill(`p {\n  gap: 16px;\n}${'\n'.repeat(60)}`)
    await time(page).and(page.locator('[aria-valuetext]')).waitFor() // Loaded.
    const knob = page.locator('.patch .knob')
    const at = () => page.evaluate(() => [document.activeElement.ariaLabel, document.activeElement.selectionStart])
    const turn = async () => {
      await css.evaluate((a) => (a.focus(), a.setSelectionRange(13, 13)))
      await page.keyboard.press('Alt+ArrowUp')
      await knob.focus()
    }
    const value = async () => (await css.inputValue()).match(/gap: (.*);/)[1]
    await turn()
    await page.keyboard.press('Shift+ArrowUp')
    assert.equal(await value(), '27px', 'with Shift ten times as fast, as when dragged')
    const top = await page.locator('.code-sheet').evaluate((e) => e.scrollTop)
    for (const key of ['Home', 'End']) await page.keyboard.press(key)
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    assert.equal(await page.locator('.code-sheet').evaluate((e) => e.scrollTop), top, 'the code does not scroll')
    await page.keyboard.press('Escape')
    assert.deepEqual([await value(), ...await at()], ['27px', 'CSS code', 13], 'Escape keeps the value')
    await turn()
    await page.keyboard.press('Enter')
    assert.deepEqual([await value(), ...await at()], ['28px', 'CSS code', 13])
    await turn()
    await page.keyboard.press('ControlOrMeta+z')
    assert.equal((await at())[0], 'CSS code', 'undo takes the knob away, but not the focus')
    assert.equal(await knob.isVisible(), false)
    // Beside the value the keys move the line, and the value stays.
    await css.evaluate((a) => a.setSelectionRange(6, 6))
    await page.keyboard.press('Alt+ArrowUp')
    assert.match(await css.inputValue(), /^  gap: 16px;\np \{/)
  })

  scenario('turning the same value again soon goes on with the same step', async (page) => {
    const css = editor(page, 'CSS')
    await css.fill('p { margin: 10px; top: 20px }')
    await time(page).and(page.locator('[aria-valuetext]')).waitFor() // Loaded.
    const steps = async () => Number((await time(page).getAttribute('aria-valuetext')).split(' ')[0])
    const start = await steps()
    /** Several key presses, so close together that a slow machine makes no difference. */
    const tap = (value, keys, wait = 0) => css.evaluate(async (a, [value, keys, wait]) => {
      if (wait) await new Promise((done) => setTimeout(done, wait))
      a.focus()
      a.setSelectionRange(a.value.indexOf(value), a.value.indexOf(value))
      for (const key of keys) for (const type of ['keydown', 'keyup']) a.dispatchEvent(new KeyboardEvent(type, { key, altKey: true, bubbles: true, cancelable: true }))
    }, [value, keys, wait])
    await tap('10px', ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowUp'])
    assert.deepEqual([await css.inputValue(), await steps()], ['p { margin: 12px; top: 20px }', start + 1])
    await tap('20px', ['ArrowUp', 'ArrowUp'])
    assert.equal(await steps(), start + 2, 'another value is another step')
    await tap('22px', ['ArrowUp'], 1100)
    assert.equal(await steps(), start + 3, 'and so is the same one later')
    for (const text of ['12px; top: 22px', '12px; top: 20px', '10px; top: 20px']) {
      await page.keyboard.press('ControlOrMeta+z')
      assert.equal(await css.inputValue(), `p { margin: ${text} }`)
    }
    await page.locator('.readout:not([data-on])').waitFor({ state: 'attached' })
  })

  scenario('long lines wrap, with the colors under the caret and the numbers beside them', async (page) => {
    const css = editor(page, 'CSS')
    const long = `p { ${'margin: 1px; '.repeat(20)}top: 42px }`
    await css.fill(`${long}\n${'x'.repeat(200)}\n\n\ta 你好 ${'wörter und mehr '.repeat(12)}\nlast { top: 7px }`)
    const check = () => page.waitForFunction(() => {
      const area = document.querySelector('#css textarea')
      const [lines, gutter, root] = ['.code-lines', '.code-gutter', '.code'].map((s) => document.querySelector(`#css ${s}`))
      return root.scrollWidth <= root.clientWidth && Math.abs(lines.offsetHeight - area.offsetHeight) < 1 && Math.abs(gutter.offsetHeight - area.offsetHeight) < 1 && root.offsetHeight >= area.offsetHeight && area.offsetHeight > 250
    })
    await check()
    await page.setViewportSize({ width: 1000, height: 800 })
    await check()
    // Hardly too long for one row.
    for (let n = 25; n < 60; n++) {
      await css.fill(`${'ab '.repeat(n / 3)}${'c'.repeat(n % 3)}\n`.repeat(12))
      await check()
    }
    await css.fill(`${long}\nlast { top: 7px }`)
    await time(page).and(page.locator('[aria-valuetext]')).waitFor()
    const { x, y, width, height } = await painted(page, 'css', '42px')
    await page.mouse.click(x + width / 2, y + height / 2)
    await settled(page)
    const mark = await page.locator('.value b').boundingBox()
    assert.ok(Math.abs(mark.x - x) < 1.5 && Math.abs(mark.y + mark.height / 2 - y - height / 2) < 2, 'the mark is in the right row')
    assert.equal(await page.locator('.patch .knob').getAttribute('aria-valuenow'), '42')
  })

  scenario('the arrow keys go from one language to the next, and around', async (page) => {
    const long = `/* ${'word '.repeat(60)}*/`
    const code = { HTML: '<p>\n</p>', CSS: `${long}\n${'a {}\n'.repeat(60)}${long}`, JS: 'let a\nlet b', 'README.md': '' }
    for (const [name, text] of Object.entries(code)) await editor(page, name).fill(text)
    await page.waitForFunction(() => performance.getEntriesByType('resource').some((r) => /complete-/.test(r.name) && r.responseEnd)) // Loads on the first focus.
    const put = (name, at) => editor(page, name).evaluate((a, at) => (a.focus(), a.setSelectionRange(at, at)), at)
    const press = async (key) => {
      await page.keyboard.press(key)
      return page.evaluate(() => [document.activeElement.ariaLabel.replace(' code', ''), document.activeElement.selectionStart])
    }
    /** The caret's row is below the heading, and not below the window. */
    const inView = () => page.evaluate(() => {
      const [area, sheet] = [document.activeElement, document.querySelector('.code-sheet').getBoundingClientRect()]
      const { top, bottom } = area.getBoundingClientRect()
      return area.selectionStart < 9 ? top >= sheet.top + 47 && top < sheet.bottom : bottom <= sheet.bottom && bottom > sheet.top + 47
    })
    await put('HTML', 2)
    assert.deepEqual(await press('ArrowDown'), ['HTML', 6], 'first through its own lines')
    assert.deepEqual(await press('ArrowDown'), ['CSS', 2], 'in the same column')
    assert.ok(await inView())
    assert.equal((await press('ArrowDown'))[0], 'CSS', 'a long line has several rows')
    assert.ok((await press('ArrowUp'))[1] < 9)
    assert.deepEqual(await press('ArrowUp'), ['HTML', 6])
    await put('JS', 3)
    const [name, at] = await press('ArrowUp')
    assert.equal(name, 'CSS')
    assert.ok(at > code.CSS.length - long.length + 9 && at < code.CSS.length, 'the last row of a long line')
    assert.ok(await inView())
    assert.deepEqual(await press('ArrowDown'), ['JS', 3])
    await press('ArrowDown')
    assert.deepEqual(await press('ArrowDown'), ['README.md', 0])
    assert.deepEqual(await press('ArrowDown'), ['HTML', 0], 'from the very bottom to the top')
    assert.ok(await inView())
    assert.deepEqual(await press('ArrowUp'), ['README.md', 0], 'and back')
    await put('JS', 8)
    assert.deepEqual(await press('Shift+ArrowDown'), ['JS', 8], 'a selection stays in its language')
  })

  scenario('the knob makes room for a long value, and goes when the cursor leaves it', async (page) => {
    const css = editor(page, 'CSS')
    const patch = page.locator('.patch')
    const to = (text) => css.evaluate((a, text) => (a.focus(), a.setSelectionRange(a.value.indexOf(text) + 1, a.value.indexOf(text) + 1)), text)
    const measure = () => page.evaluate(() => {
      const range = new Range()
      range.selectNodeContents(document.querySelectorAll('#css .code-lines > div')[1])
      const box = (e) => e.getBoundingClientRect()
      const { left, right, top, bottom } = box(document.querySelector('.patch .knob'))
      // Of the row that the value is in.
      const value = box(document.querySelector('.value b'))
      const row = [...range.getClientRects()].filter((r) => r.top < value.bottom - 4 && r.bottom > value.top + 4)
      return { end: Math.max(...row.map((r) => r.right)), line: Math.max(...row.map((r) => r.bottom)), cable: box(document.querySelector('.patch')).left, left, right, top, bottom, room: box(document.querySelector('.code-sheet')).right }
    })
    await css.fill('body {\n  background: red;\n}')
    await time(page).and(page.locator('[aria-valuetext]')).waitFor()
    await to('red')
    const [ends, rights] = [new Set(), []]
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Alt+ArrowUp')
      const { end, cable, left } = await measure()
      assert.ok(cable - end > 4 && cable - end < 12 && left > cable, JSON.stringify({ end, cable, left }))
      ends.add(end)
      await settled(page)
      rights.push((await measure()).right)
    }
    assert.ok(ends.size > 3, 'the names had different lengths')
    assert.deepEqual(rights, rights.toSorted((a, b) => a - b), 'the knob never goes back')
    assert.ok(new Set(rights).size < ends.size && rights.at(-1) > rights[0], 'it stays until it is pushed')
    // Off the value, by key, by hand and into another editor.
    await page.keyboard.press('ArrowUp')
    await patch.waitFor({ state: 'hidden' })
    await to(': ')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Alt+ArrowUp')
    await patch.waitFor()
    await editor(page, 'JS').focus()
    await patch.waitFor({ state: 'hidden' })
    // Too long for a knob beside it.
    await page.setViewportSize({ width: 402, height: 600 })
    // Without a space, at which the value could go to the next row.
    await css.fill('body {\n  --background-of-the-page:red;\n}')
    await to('red')
    for (let i = 0; i < 40 && !(await patch.getAttribute('data-below') === ''); i++) {
      await page.keyboard.press('Alt+ArrowUp')
      await settled(page)
      const { end, line, left, right, top, room } = await measure()
      assert.ok(right <= room && (left > end || top >= line - 4), JSON.stringify({ i, end, line, left, right, top, room }))
    }
    assert.equal(await patch.getAttribute('data-below'), '')
  })

  scenario('a knob is close to its number in a long line too, and stays there while it turns', async (page) => {
    const css = editor(page, 'CSS')
    await css.fill('\np { box-shadow: 9px 0 0 #ccc, 0 0 1px #ccc }')
    await time(page).and(page.locator('[aria-valuetext]')).waitFor()
    const { x, y, width, height } = await painted(page, 'css', '9px')
    await page.mouse.click(x + 4, y + height / 2)
    await settled(page)
    const knob = page.locator('.patch .knob')
    const from = await knob.boundingBox()
    assert.ok(from.x > x + width && from.x + from.width < x + 200, JSON.stringify([x, from]))
    await slide(page, knob, 0, -80)
    assert.match(await css.inputValue(), /shadow: 29px 0/)
    assert.equal((await knob.boundingBox()).x, from.x)
  })

  scenario('a knob in the first row is not cut off by the heading', async (page) => {
    await editor(page, 'CSS').fill('p { margin: 10px }')
    await time(page).and(page.locator('[aria-valuetext]')).waitFor()
    const { x, y, width, height } = await painted(page, 'css', '10px')
    await page.mouse.click(x + width / 2, y + height / 2)
    await settled(page)
    assert.ok(await page.locator('.patch .knob').evaluate((e) => {
      const { x, y, width, height } = e.getBoundingClientRect()
      return [2, height - 2].every((d) => document.elementFromPoint(x + width / 2, y + d) === e)
    }))
  })

  scenario('the knob of a value is yellow in all languages', async (page) => {
    const yellow = await page.evaluate(() => Object.assign(document.body.appendChild(document.createElement('i')), { style: 'color: #ffb81c' }) && getComputedStyle(document.body.lastChild).color)
    for (const [language, code] of [['CSS', 'p { opacity: 1 }'], ['JS', 'const n = 5']]) {
      const field = editor(page, language)
      await field.fill(code)
      await time(page).and(page.locator('[aria-valuetext]')).waitFor()
      await field.evaluate((a) => { const at = a.value.search(/\d/) + 1; a.focus(); a.setSelectionRange(at, at) })
      await page.keyboard.press('Alt+ArrowUp')
      assert.equal(await page.locator('.value b').evaluate((e) => getComputedStyle(e).backgroundColor), yellow, language)
    }
  })

  scenario('a color goes on the knob too, and keeps its text when turned back', async (page) => {
    const css = editor(page, 'CSS')
    await css.fill('h1 { background: #ffc0cb }\np { color: #808080; fill: #f008 }')
    await time(page).and(page.locator('[aria-valuetext]')).waitFor()
    const click = async (text) => {
      const { x, y, width, height } = await page.locator('#css .code-lines .color', { hasText: text }).boundingBox()
      await page.mouse.click(x + width / 2, y + height / 2)
    }
    const knob = page.locator('.patch .knob')
    await click('#ffc0cb')
    assert.equal(await knob.getAttribute('aria-label'), 'background, on the knob')
    assert.equal(await knob.getAttribute('aria-valuetext'), 'hue 350')
    await knob.focus()
    await page.keyboard.press('PageUp')
    assert.match(await css.inputValue(), /background: #ffd5c0 }/)
    await accessible(page, 'with a color on the knob')
    const turned = () => page.locator('.patch').evaluate((e) => Math.round(parseFloat(e.style.getPropertyValue('--at'))))
    assert.equal(await turned(), 380, 'on, not back')
    assert.equal(await page.locator('.readout[data-on]').count(), 0, 'the result shows it')
    assert.equal(await knob.evaluate((e) => getComputedStyle(e, '::after').boxShadow.match(/rem|px 0px 0px/g).length), 12)
    await page.keyboard.press('PageDown')
    assert.match(await css.inputValue(), /background: #ffc0cb }/)
    await click('#808080')
    await knob.focus()
    await page.keyboard.press('PageUp')
    assert.match(await css.inputValue(), /color: #9a9a9a;/, 'a gray gets lighter')
    assert.equal(await turned(), 31, 'between black on the left and white on the right')
    // In the editor, by key.
    await css.evaluate((a) => (a.focus(), a.setSelectionRange(a.value.indexOf('f008'), a.value.indexOf('f008'))))
    await page.keyboard.press('Alt+ArrowUp')
    assert.match(await css.inputValue(), /fill: #ff0d0088 }/, 'the alpha stays')
    assert.equal((await spoken(page)).at(-1), 'fill hue 3')
    await page.keyboard.press('ControlOrMeta+z')
    assert.match(await css.inputValue(), /fill: #f008 }/)
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.readout')).visibility === 'hidden')
  })

  scenario('a named color goes through the names, and around', async (page) => {
    const css = editor(page, 'CSS')
    await css.fill('h1 { background: grey }')
    await saved(page)
    await time(page).and(page.locator('[aria-valuetext]')).waitFor()
    // The names load later, and then get their line without an edit.
    await page.reload()
    await page.locator('#css .code-lines .color', { hasText: 'grey' }).waitFor()
    const { x, y, width, height } = await page.locator('#css .code-lines .color').boundingBox()
    await page.mouse.click(x + width / 2, y + height / 2)
    const knob = page.locator('.patch .knob')
    assert.equal(await knob.getAttribute('aria-valuetext'), 'grey')
    assert.equal(await page.locator('.patch[data-ring]').count(), 0, 'the simple knob')
    await knob.focus()
    const count = 1 + Number(await knob.getAttribute('aria-valuemax'))
    const seen = []
    for (let i = 0; i < count; i++) {
      await page.keyboard.press('ArrowUp')
      seen.push((await css.inputValue()).slice(17, -2))
    }
    assert.equal(seen.at(-1), 'grey', 'around, and back at its own spelling')
    assert.equal(new Set(seen).size, count)
    assert.equal(count, 139, 'each color once')
    assert.deepEqual(seen.slice(0, 2), ['darkgray', 'silver'])
    await page.keyboard.press('ArrowDown')
    assert.match(await css.inputValue(), /background: dimgr[ae]y }/)
    await page.waitForFunction(() => document.querySelector('.readout span').textContent.startsWith('dimgr'))
    await settled(page)
    const at = await knob.boundingBox()
    await page.mouse.move(at.x + 28, at.y + 28)
    await page.mouse.down()
    await page.mouse.move(at.x + 28, at.y + 17, { steps: 3 })
    await page.mouse.up()
    assert.match(await css.inputValue(), /background: grey }/, 'one step for ten pixels')
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.readout')).visibility === 'hidden')
  })

  const optioned = (page) => page.locator('.code-lines .option').evaluateAll((all) => all.map((e) => e.textContent).join())
  const options = (page, name) => page.getByRole('listbox', { name: `Options for ${name}` })

  scenario('values with options are underlined, in CSS and HTML', async (page) => {
    await page.locator('.keys').waitFor({ state: 'attached' }) // Loads with the options.
    await editor(page, 'HTML').fill('<!-- <input type="email"> -->\n<input type="email" id="text">\n<p style="display: flex">display: grid; type="url"</p>\n<style>b { position: sticky }</style>')
    await editor(page, 'CSS').fill('a:hover, b {\n  overflow: hidden;\n  border: 1px solid;\n  font-family: serif;\n  color: red;\n  text-align: center !important;\n  /* display: flex; */\n  display: flexy;\n  --x: auto;\n}')
    await editor(page, 'JS').fill('const display = "display: flex;"')
    assert.equal(await optioned(page), 'email,flex,sticky,hidden,center')
  })

  scenario('a click on a value lists its options, and the result follows', async (page) => {
    const css = editor(page, 'CSS')
    await css.fill('p {\n  overflow: hidden;\n  top: 1px;\n}')
    await editor(page, 'HTML').fill('<p>x</p>')
    await result(page).getByText('x').waitFor()
    const word = page.locator('#css .option')
    const list = options(page, 'overflow')
    const selected = () => list.getByRole('option', { selected: true }).textContent()
    const click = async () => {
      const { x, y, width, height } = await word.boundingBox()
      await page.mouse.click(x + width / 2, y + height / 2)
      await list.waitFor()
      await settled(page)
    }
    await word.waitFor()
    await click()
    assert.deepEqual(await list.getByRole('option').allTextContents(), ['auto', 'hidden', 'scroll', 'visible', 'clip'])
    assert.equal(await selected(), 'hidden')
    const [mark, box, at] = await Promise.all([page.locator('.choice').boundingBox(), list.boundingBox(), word.boundingBox()])
    assert.ok(Math.abs(mark.x - at.x) < 1.5 && Math.abs(mark.width - at.width) < 1.5, 'the mark is on the word')
    assert.ok(box.y >= at.y + at.height - 2 && box.y < at.y + 40, 'the list is below it')
    await accessible(page, 'with the options open')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('v')
    assert.match(await css.inputValue(), /overflow: visible;/, 'at once')
    await page.waitForFunction(() => document.querySelector('.choice').textContent === 'visible')
    await page.keyboard.press('End')
    await page.keyboard.press('ArrowDown')
    assert.equal(await selected(), 'auto', 'around')
    await result(page).locator('p').evaluate(async (p) => { while (getComputedStyle(p).overflow !== 'auto') await new Promise(requestAnimationFrame) })
    await page.keyboard.press('Enter')
    await list.waitFor({ state: 'hidden' })
    await said(page, 'overflow auto')
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'CSS code', 'typing can go on')
    await page.keyboard.press('ControlOrMeta+z')
    assert.match(await css.inputValue(), /overflow: hidden;/, 'one step')
    await click()
    await list.getByRole('option', { name: 'scroll' }).click()
    assert.match(await css.inputValue(), /overflow: scroll;/)
    await list.waitFor({ state: 'hidden' })
    // By key alone. Escape takes it back.
    await css.evaluate((a) => a.setSelectionRange(a.value.indexOf('scroll') + 2, a.value.indexOf('scroll') + 2))
    await page.keyboard.press('Alt+ArrowDown')
    await list.waitFor()
    await page.keyboard.press('ArrowUp')
    assert.match(await css.inputValue(), /overflow: hidden;/)
    await page.keyboard.press('Escape')
    await list.waitFor({ state: 'hidden' })
    assert.match(await css.inputValue(), /overflow: scroll;/)
    // As in a select: several letters find a word, the same one again goes on. Alt ↑ and ↓ go on and back, and do not close.
    const selectedIn = (name) => options(page, name).getByRole('option', { selected: true }).textContent()
    const shutDisplay = async (text) => {
      await options(page, 'display').waitFor({ state: 'hidden' })
      await page.locator('.choice').waitFor({ state: 'detached' })
      assert.equal(await css.inputValue(), text)
      assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'CSS code')
    }
    const before = await css.inputValue()
    await css.fill('p { display: flex; gap: 16px }')
    await word.waitFor()
    await css.evaluate((a) => a.setSelectionRange(14, 14))
    await css.press('Alt+ArrowDown')
    await options(page, 'display').waitFor()
    await page.keyboard.type('inline-f')
    assert.equal(await selectedIn('display'), 'inline-flex')
    await page.waitForTimeout(750) // The next letter begins another word.
    await page.keyboard.type('gg')
    assert.equal(await selectedIn('display'), 'grid')
    await page.keyboard.press('Home')
    await page.keyboard.press('PageDown')
    assert.equal(await selectedIn('display'), await options(page, 'display').getByRole('option').nth(10).textContent())
    await page.keyboard.press('PageUp')
    const first = await selectedIn('display')
    await page.keyboard.press('Alt+ArrowDown')
    assert.notEqual(await selectedIn('display'), first)
    await page.keyboard.press('Alt+ArrowUp')
    assert.equal(await selectedIn('display'), first)
    await page.keyboard.press('Alt+ArrowUp') // Around, to the last one.
    assert.equal(await selectedIn('display'), await options(page, 'display').getByRole('option').last().textContent())
    await page.keyboard.press('Home')
    await page.keyboard.press('Enter')
    await shutDisplay('p { display: block; gap: 16px }')
    // Undo takes back what was tried out, and closes the list: it would write over the wrong text.
    for (const key of ['Escape', 'ArrowDown']) {
      await css.press('Alt+ArrowDown')
      await options(page, 'display').waitFor()
      await page.keyboard.press('End')
      await page.keyboard.press('ControlOrMeta+z')
      await shutDisplay('p { display: block; gap: 16px }')
      await page.keyboard.press(key)
      assert.equal(await css.inputValue(), 'p { display: block; gap: 16px }')
      await css.evaluate((a) => a.setSelectionRange(14, 14))
    }
    await css.fill(before)
    await word.waitFor()
    // A click elsewhere closes it, and keeps what was chosen.
    await click()
    await page.keyboard.press('Home')
    await page.mouse.click(1000, 500)
    await list.waitFor({ state: 'hidden' })
    assert.match(await css.inputValue(), /overflow: auto;/)
    await page.locator('.choice').waitFor({ state: 'detached' }) // A moment after the list.
  })

  scenario('undo inside the value list closes it and Escape preserves the next line', async (page) => {
    const css = editor(page, 'CSS')
    const original = 'p {\n  display: flex;\n  gap: 12px;\n}'
    const changed = original.replace('flex', 'table-row-group')
    const list = options(page, 'display')
    await css.fill(original)
    await page.locator('#css .option').waitFor()
    await css.evaluate((area) => {
      const at = area.value.indexOf('flex') + 1
      area.setSelectionRange(at, at)
    })
    await page.keyboard.press('Alt+ArrowDown')
    await list.waitFor()
    await page.keyboard.press('End')
    assert.equal(await css.inputValue(), changed)
    await page.keyboard.press('ControlOrMeta+z')
    assert.equal(await css.inputValue(), original)
    await page.keyboard.press('Escape')
    assert.equal(await css.inputValue(), original)
    await list.waitFor({ state: 'hidden' })
    await page.keyboard.press('ControlOrMeta+Shift+z')
    assert.equal(await css.inputValue(), changed, 'Escape leaves redo available')

    // Undo can also come from the editor's beforeinput handler while the list has focus.
    await page.keyboard.press('Alt+ArrowUp')
    await list.waitFor()
    await css.evaluate((area) => area.dispatchEvent(new InputEvent('beforeinput', { inputType: 'historyUndo', cancelable: true })))
    await list.waitFor({ state: 'hidden' })
    await page.keyboard.press('Escape')
    assert.equal(await css.inputValue(), original)
  })

  scenario('with a finger, the options open and the keyboard stays closed', async (page) => {
    await editor(page, 'HTML').fill('<input type="email">')
    const word = page.locator('#html .option')
    await word.waitFor()
    const { x, y, width, height } = await word.boundingBox()
    await page.touchscreen.tap(x + width / 2, y + height / 2)
    const list = options(page, 'type')
    await list.waitFor()
    assert.equal(await page.evaluate(() => document.activeElement.role), 'listbox')
    await list.getByRole('option', { name: 'date', exact: true }).tap()
    assert.equal(await editor(page, 'HTML').inputValue(), '<input type="date">')
    await list.waitFor({ state: 'hidden' })
    // The browser tells the app a moment after the list is gone.
    await page.waitForFunction(() => document.activeElement === document.body, null, { timeout: 2000 })
  }, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  scenario('with a finger, a number goes on the knob and the keyboard stays closed', async (page) => {
    await editor(page, 'CSS').fill('p { margin: 10px }')
    await editor(page, 'CSS').blur()
    await time(page).and(page.locator('[aria-valuetext]')).waitFor()
    const { x, y, width, height } = await painted(page, 'css', '10px')
    await page.touchscreen.tap(x + width / 2, y + height / 2)
    await page.locator('.patch .knob').waitFor()
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'BODY')
  }, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  scenario('an on-screen keyboard leaves room for the code, and gets the keys it lacks', async (page) => {
    const css = editor(page, 'CSS')
    assert.equal(await page.getByRole('group', { name: 'Typing help' }).count(), 0)
    await css.focus()
    await keyboard(page, 340)
    const bar = await page.locator('header').boundingBox()
    assert.ok(Math.abs(bar.y + bar.height - (844 - 340)) < 1, 'the bar is right above it')
    const right = await page.locator('.keys').evaluate((e) => Math.max(...[...e.children].map((c) => c.getBoundingClientRect().right)))
    assert.ok(right <= 390, `all keys fit: ${right}`)
    assert.ok((await css.evaluate((a) => a.getBoundingClientRect().bottom)) < bar.y, 'the line with the caret is in view')
    await page.keyboard.type('p ')
    await press(page, 'Opening brace')
    assert.equal(await css.inputValue(), 'p {}', 'pairs close, as when typed')
    await page.keyboard.type('--a')
    await press(page, 'Colon')
    await press(page, 'Hash')
    await page.keyboard.type('fff')
    await press(page, 'Semicolon')
    assert.equal(await css.inputValue(), 'p {--a:#fff;}')
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'CSS code')
    await page.keyboard.press('ControlOrMeta+z')
    assert.equal(await css.inputValue(), 'p {}', 'one step, with what was typed')
    await keyboard(page, 0)
    assert.equal(await page.getByRole('group', { name: 'Typing help' }).count(), 0)
  }, { viewport: { width: 390, height: 844 } })

  scenario('the app stays on screen when Safari slides the page up for its keyboard', async (page) => {
    await editor(page, 'HTML').focus()
    await keyboard(page, 340)
    // What Safari 27.3 then reports, by WebKit 332686. No browser here does it by itself.
    const slide = (pageTop) => page.evaluate((pageTop) => {
      Object.defineProperty(window.visualViewport, 'pageTop', { value: pageTop, configurable: true })
      window.visualViewport.dispatchEvent(new Event('scroll'))
      return [document.querySelector('#app').getBoundingClientRect().top + scrollY, document.querySelector('.bar').getBoundingClientRect().bottom + scrollY - innerHeight]
    }, pageTop)
    assert.deepEqual(await slide(98), [98, 98])
    assert.deepEqual(await slide(0), [0, 0])
    await slide(98)
    await keyboard(page, 0)
    await page.waitForFunction(() => !document.querySelector('#app').style.top)
  })

  scenario('the fields that Safari’s arrows land on hand the focus to the next editor', async (page) => {
    await editor(page, 'HTML').focus()
    await keyboard(page, 340)
    const step = (name) => page.locator('.step').nth(name === 'Previous' ? 0 : 1)
    const at = () => page.evaluate(() => document.activeElement.closest('section').id)
    assert.equal(await step('Previous').isVisible(), false, 'nothing is before the first')
    // Safari passes by what something else is in front of.
    const isOnTop = (name) => step(name).evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect()
      return document.elementFromPoint(x + width / 2, y + height / 2) === el
    })
    assert.ok(await isOnTop('Next'))
    assert.equal(await step('Next').getAttribute('aria-hidden'), 'true')
    await step('Next').evaluate((el) => el.focus())
    assert.equal(await at(), 'css')
    assert.ok(await isOnTop('Previous'))
    await step('Next').evaluate((el) => el.focus())
    await step('Next').evaluate((el) => el.focus())
    assert.equal(await at(), 'md')
    assert.equal(await step('Next').isVisible(), false, 'nothing is after the last')
    await step('Previous').evaluate((el) => el.focus())
    assert.equal(await at(), 'js')
    await keyboard(page, 0)
    assert.equal(await step('Next').isVisible(), false)
  })

  for (const [width, symbols] of [[320, 4], [360, 5], [390, 6], [430, 6]]) scenario(`at ${width} pixels each key above the keyboard is as large as those of an iPhone`, async (page) => {
    for (const language of ['HTML', 'CSS', 'JS', 'README.md']) {
      await editor(page, language).focus()
      await page.locator(`.keys[data-for="${language === 'README.md' ? 'md' : language.toLowerCase()}"]`).waitFor()
      const keys = await page.locator('.keys .key:visible').evaluateAll((all) => all.map((e) => {
        const { width, height, right } = e.getBoundingClientRect()
        return { name: e.ariaLabel, width, height, right }
      }))
      assert.equal(keys.length, symbols + 2, `${language}: with Tab, and the one that hides the keyboard`)
      assert.ok(keys[0].name === 'Tab' && keys[0].width > keys[1].width + 8, 'Tab is wider')
      for (const key of keys) assert.ok(key.name !== 'undefined' && key.width >= 32 && key.height >= 42 && key.right <= width, `${language}: ${JSON.stringify(key)}`)
    }
  }, { viewport: { width, height: 500 }, hasTouch: true, isMobile: true })

  /** The dots in the list, without the commands. */
  const titles = async (page) => dots(page).locator('.dots li:not([inert]) .tile .text').allInnerTexts() // Not what is just going.
  const fork = async (page, title) => {
    await (await openDots(page)).getByRole('button', { name: 'Fork', exact: true }).click()
    await page.waitForFunction((t) => document.querySelector('.title').value === t, title)
    await said(page, `Forked: this is now ${title}`)
    await dots(page).waitFor({ state: 'hidden' }) // Its row is seen twice first.
  }
  const undo = async (page) => {
    await editor(page, 'HTML').press('ControlOrMeta+z')
  }
  scenario('the dots list edited dots and switches between them, each with its own undo', async (page) => {
    await (await openDots(page)).getByText('Dots you edit show up here').waitFor()
    assert.deepEqual(await titles(page), [], 'an empty dot is not one yet')
    // Typing only whitespace or renaming an empty dot does not save it locally.
    await page.keyboard.press('Escape')
    await editor(page, 'HTML').fill('   \n\t  ')
    await page.getByLabel('Dot title').fill('Just spaces')
    await page.waitForTimeout(500)
    await openDots(page)
    assert.deepEqual(await titles(page), [], 'a whitespace-only dot is not saved')
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(() => document.activeElement.className), 'key logo', 'the focus returns')
    await makeDot(page, 'First', '<p>1</p>')
    await editor(page, 'HTML').fill('<p>1b</p>') // Not saved yet when leaving.
    await newDot(page)
    await makeDot(page, 'Second', '<p>2</p>')
    await openDots(page)
    assert.deepEqual(await titles(page), ['Second', 'First'])
    assert.match(await tile(page, 'First').innerText(), /just now/)
    assert.equal(await tile(page, 'Second').getAttribute('aria-current'), 'page')
    assert.match(await tile(page, 'Second').innerText(), /Open now/)
    await dots(page).locator('iframe').nth(1).waitFor()
    await accessible(page)
    // Switching at once must not lose the last edit.
    await page.keyboard.press('Escape')
    await editor(page, 'HTML').fill('<p>2b</p>')
    await openDots(page)
    await tile(page, 'First').click()
    await reopened(page, 'First')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>1b</p>')
    await undo(page)
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>1</p>')
    await page.waitForTimeout(500)
    await page.goBack()
    await reopened(page, 'Second')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2b</p>')
    await undo(page)
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2</p>')
    await openDots(page)
    assert.equal((await titles(page)).length, 2)
    await tile(page, 'Second').click() // The one that is open: back to it.
    await dots(page).waitFor({ state: 'hidden' })
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2</p>')
  })

  /** The search field's line, the sheet it is in, and how much room there is. */
  const places = async (page) => {
    await settled(page)
    const [sheet, line] = await Promise.all([dots(page).boundingBox(), page.getByRole('search').boundingBox()])
    return { sheet, line }
  }

  for (const by of ['the bar', 'Escape', 'its cross', 'the key that opened it', 'the dot that is open']) scenario(`the sheet with the dots goes away by ${by}, and leaves everything as it was`, async (page) => {
    await makeDot(page, 'Pine', '<button>0</button>')
    await editor(page, 'JS').fill('let n = 0; document.querySelector("button").onclick = (e) => (e.target.textContent = ++n)\ndocument.body.style.margin = 0; document.querySelector("button").style = "width: 100%; height: 100vh"')
    await saved(page)
    await result(page).getByRole('button').click()
    await result(page).getByText('1').waitFor()
    const css = editor(page, 'CSS')
    await css.evaluate((a) => {
      a.value = '\n'.repeat(100)
      a.dispatchEvent(new InputEvent('input'))
    })
    await saved(page)
    await css.focus()
    const state = () => page.evaluate(() => {
      const rect = (s) => JSON.stringify(document.querySelector(s).getBoundingClientRect())
      window.frame ??= document.querySelector('iframe:not([inert])')
      return [rect('.preview'), rect('.sheet'), rect('.bar'), document.querySelector('.code-sheet').scrollTop, document.querySelector('main').dataset.view, window.frame === document.querySelector('iframe:not([inert])')]
    })
    const before = await state()
    await search(page)
    const { sheet, line } = await places(page)
    const code = await page.locator('.sheet').boundingBox()
    const res = await box(page, 'Result')
    assert.deepEqual([sheet.x, sheet.y, sheet.height], [0, 64, 656], 'from the bar to the bottom')
    assert.ok(line.y - sheet.y < 10, 'with the search on top')
    assert.ok(sheet.width >= code.x + code.width && sheet.width <= res.x, 'as wide as the code')
    assert.deepEqual(await state(), before)
    const [x, y] = [res.x + res.width / 2, res.y + res.height / 2]
    await ({
      'the bar': () => page.mouse.click(400, 30),
      Escape: () => page.keyboard.press('Escape'),
      'its cross': () => page.getByRole('button', { name: 'Close dots' }).click(),
      'the key that opened it': () => page.keyboard.press('ControlOrMeta+k'),
      'the dot that is open': () => tile(page, 'Pine').click(),
    })[by]()
    await closed(page)
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'CSS code')
    assert.deepEqual(await state(), before)
    await page.waitForTimeout(300)
    assert.equal(await result(page).getByRole('button').innerText(), '1', 'the click did not reach the dot, and it was not loaded again')
    await page.mouse.click(x, y)
    await result(page).getByText('2').waitFor()
  })

  scenario('the logo gets the focus back too, and Tab goes from the search to the dots', async (page) => {
    await openDots(page)
    await page.keyboard.press('Tab')
    assert.match(await page.evaluate(() => document.activeElement.textContent), /New dot/)
    await page.keyboard.press('Escape')
    await closed(page)
    assert.equal(await page.evaluate(() => document.activeElement.className), 'key logo')
    // Results are next to the search.
    await search(page, 'dark')
    const { line } = await places(page)
    assert.ok((await dots(page).getByRole('option').first().boundingBox()).y - line.y - line.height < 60)
  })

  for (const [device, width, height] of [['a phone', 390, 844], ['a tablet', 820, 1180], ['a tablet on its side', 1180, 820]]) scenario(`on ${device} the dots cover the code, with the search on top`, async (page) => {
    await page.getByRole('button', { name: 'dotsixteen, dots' }).tap()
    await dots(page).waitFor()
    await settled(page)
    let { sheet, line } = await places(page)
    if (width < height) assert.deepEqual(sheet, { x: 0, y: 0, width, height: height - 64 }, 'the bar stays')
    else assert.ok(sheet.y === 64 && sheet.height === height - 64 && sheet.x === 0)
    assert.ok(line.y - sheet.y < 10)
    assert.equal(await page.evaluate(() => document.activeElement.id), 'dots', 'the keyboard stays closed')
    const [row, rows] = [await tile(page, 'New dot').boundingBox(), await dots(page).locator('ul').first().boundingBox()]
    assert.deepEqual([row.x, row.width, row.height].map(Math.round), [rows.x, rows.width, 48].map(Math.round), 'rows, as in the search')
    await page.getByRole('combobox', { name: 'Search dots' }).tap()
    await keyboard(page, 340)
    ;({ sheet, line } = await places(page))
    assert.ok(sheet.y + sheet.height <= height - 340, 'above the keyboard')
    assert.ok(line.y - sheet.y < 10)
    assert.equal(await page.getByRole('group', { name: 'Typing help' }).count(), 0)
    await page.keyboard.type('dark')
    const first = await dots(page).getByRole('option').first().boundingBox()
    assert.ok(first.y - line.y - line.height < 60, 'results are next to the search')
    await page.getByRole('button', { name: 'Close dots' }).tap()
    await closed(page)
    assert.equal(await page.evaluate(() => document.activeElement.className), 'key logo')
  }, { viewport: { width, height }, hasTouch: true, isMobile: true })

  for (const native of [true, false]) for (const [width, height] of [[390, 844], [1180, 820]]) scenario(`a cross takes the place of the logo and always closes the dots, ${width} pixels wide${native ? '' : ', in a browser without closedby'}`, async (page) => {
    if (!native) {
      await page.addInitScript(() => {
        delete HTMLDialogElement.prototype.closedBy
        const { setAttribute } = Element.prototype
        Element.prototype.setAttribute = function (name, value) { if (name !== 'closedby') setAttribute.call(this, name, value) }
      })
      await page.reload()
    }
    const logo = await page.locator('.logo').boundingBox()
    const [x, y] = [logo.x + logo.width / 2, logo.y + logo.height / 2]
    const cross = page.getByRole('button', { name: 'Close dots' })
    for (let i = 0; i < 5; i++) {
      await page.touchscreen.tap(x, y)
      await dots(page).waitFor()
      assert.deepEqual(await cross.boundingBox(), logo)
      if (i === 2) await page.getByRole('combobox', { name: 'Search dots' }).tap()
      await page.touchscreen.tap(x, y)
      await closed(page)
    }
    // The rest of the bar closes them too.
    await page.touchscreen.tap(x, y)
    await dots(page).waitFor()
    await page.touchscreen.tap(x + 150, y)
    await closed(page)
  }, { viewport: { width, height }, hasTouch: true, isMobile: true })

  scenario('without the logo in sight, the cross is above the search, at the right', async (page) => {
    const beside = async () => {
      await search(page)
      const { sheet } = await places(page)
      const cross = await page.getByRole('button', { name: 'Close dots' }).boundingBox()
      const label = await dots(page).locator('search label').boundingBox()
      const field = await dots(page).locator('.field').boundingBox()
      assert.ok(cross.y >= sheet.y && cross.y + cross.height <= field.y)
      assert.ok(Math.abs(cross.y + cross.height / 2 - label.y - label.height / 2) < 1, 'in the line of the label')
      assert.ok(Math.abs(cross.x + cross.width - field.x - field.width) <= 4, 'at the right')
      await page.getByRole('button', { name: 'Close dots' }).click()
      await closed(page)
    }
    await tapDivider(page)
    await beside()
    await tapDivider(page)
    await page.setViewportSize({ width: 800, height: 400 })
    await beside()
  })

  /** Puts these into the recent dots, and shows them. */
  const showPictures = async (page, dots) => {
    await page.evaluate(async (dots) => {
      const index = []
      for (const [title, ...code] of dots) {
        const packed = new Blob([JSON.stringify([title, ...code])]).stream().pipeThrough(new CompressionStream('deflate-raw'))
        const link = '1' + new Uint8Array(await new Response(packed).arrayBuffer()).toBase64({ alphabet: 'base64url', omitPadding: true })
        localStorage.setItem(`dot:${title}`, link)
        index.push({ id: title, title, time: Date.now(), size: link.length })
      }
      localStorage.dots = JSON.stringify(index)
    }, dots)
    await openDots(page)
  }
  const pictureOf = (page, title) => tile(page, title).locator('.picture')
  /** The page of the dot in its picture, once it stands still. */
  const drawn = async (page, title) => {
    await pictureOf(page, title).scrollIntoViewIfNeeded() // Not drawn before.
    await pictureOf(page, title).locator('iframe[style*="opacity: 1"]').waitFor()
    return pictureOf(page, title).locator('iframe').contentFrame()
  }

  scenario('pictures of dots show what their scripts did in the first second, and stand still', async (page, context) => {
    let asked = 0
    await context.route('https://example.test/**', (route) => (asked++, route.fulfill({ body: '' })))
    await showPictures(page, [
      ['Timers', '<p></p>', '', 'let n = 0\nsetInterval(() => document.querySelector("p").textContent = ++n, 100)'],
      ['Frames', '<p></p>', '', 'const from = performance.now(), p = document.querySelector("p")\nrequestAnimationFrame(function f(t) { p.textContent = Math.round((t - from) / 100); requestAnimationFrame(f) })'],
      ['Module', '<p></p>', '', 'for (const l of "abc") { await new Promise((r) => setTimeout(r, 200)); document.querySelector("p").append(l) }'],
      ['Fades in', '<p>seen</p>', 'p { animation: in 1s both } @keyframes in { from { opacity: 0 } }', ''],
      ['Asks', '<input>', '', 'fetch("https://example.test/", { method: "POST" }).catch(() => document.body.append("refused"))\nnavigator.sendBeacon("https://example.test/")\ndocument.querySelector("input").focus()'],
      ['3D', '<canvas width="300" height="200" class="scene"></canvas>', '', 'const gl = document.querySelector("canvas").getContext("webgl")\ngl.clearColor(1, 0, 0, 1)\ngl.clear(gl.COLOR_BUFFER_BIT)'],
    ])
    const [timers, frames] = [await drawn(page, 'Timers'), await drawn(page, 'Frames')]
    assert.equal(await timers.locator('p').textContent(), '15')
    assert.equal(await frames.locator('p').textContent(), '15')
    assert.equal(await (await drawn(page, 'Module')).locator('p').textContent(), 'abc')
    assert.equal(await (await drawn(page, 'Fades in')).locator('p').evaluate((p) => getComputedStyle(p).opacity), '1')
    await (await drawn(page, 'Asks')).getByText('refused').waitFor()
    // Else the browser would take the context of the result, once there are many.
    await (await drawn(page, '3D')).locator('img').waitFor({ state: 'attached' })
    await page.waitForTimeout(300)
    assert.equal(await timers.locator('p').textContent(), '15', 'it has stopped')
    assert.equal(asked, 0)
    assert.equal(await page.evaluate(() => document.activeElement.id), 'palette-search')
    assert.equal(await pictureOf(page, 'Asks').locator('iframe').getAttribute('sandbox'), 'allow-scripts')
  })

  scenario('pictures of dots show the part where something happens', async (page) => {
    const button = '<button style="width: 100px; height: 40px">Go</button>'
    await showPictures(page, [
      ['Small', button, '', ''],
      ['Far down', `<h1>Title</h1><div style="height: 2000px"></div>${button}`, '', 'document.querySelector("button").addEventListener("click", () => {})'],
      ['Canvas', '<canvas width="600" height="400"></canvas>', '', 'const c = document.querySelector("canvas").getContext("2d")\nlet x = 300\nrequestAnimationFrame(function f() { c.clearRect(0, 0, 600, 400); c.fillRect(x++ % 500, 200, 60, 60); requestAnimationFrame(f) })'],
      ['Component', '<x-a></x-a>', '', 'customElements.define("x-a", class extends HTMLElement { constructor() { super(); this.attachShadow({ mode: "closed" }).innerHTML = "<b>In here</b>" } })'],
      ['Blue', button, 'body { background: rgb(0, 0, 255) }', ''],
      ['Everything', '<main>All</main>', 'body { margin: 0 } main { height: 100vh; background: teal }', ''],
    ])
    const scale = async (title) => {
      await drawn(page, title)
      return pictureOf(page, title).locator('iframe').evaluate((f) => new DOMMatrix(getComputedStyle(f).transform).a)
    }
    await drawn(page, 'Component')
    for (const title of ['Small', 'Far down']) {
      assert.ok(await scale(title) > 0.3, `${title}: close up`)
      const button = (await drawn(page, title)).getByRole('button')
      const inSight = async () => {
        const [outer, inner] = [await pictureOf(page, title).boundingBox(), await button.boundingBox()]
        return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height
      }
      // The rows may still move between the two.
      for (let i = 0; i < 50 && !await inSight(); i++) await page.waitForTimeout(20)
      assert.ok(await inSight(), `${title}: in sight`)
    }
    const [picture, blue] = [pictureOf(page, 'Blue'), (await drawn(page, 'Blue')).getByRole('button')]
    const offCenter = async () => {
      const [outer, inner] = [await picture.boundingBox(), await blue.boundingBox()]
      return Math.max(Math.abs(outer.x + outer.width / 2 - inner.x - inner.width / 2), Math.abs(outer.y + outer.height / 2 - inner.y - inner.height / 2))
    }
    for (let i = 0; i < 50 && await offCenter() > 2; i++) await page.waitForTimeout(20)
    assert.ok(await offCenter() <= 2, 'in the middle, although it is in a corner of the page')
    assert.equal(await picture.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(0, 0, 255)', 'the page goes on around it')
    await drawn(page, 'Everything')
    assert.equal(await pictureOf(page, 'Everything').evaluate((el) => el.style.backgroundColor), '', 'not where something would be cut off')
    assert.ok(await scale('Canvas') > 0.3, 'what is drawn, not the empty canvas')
  })

  scenario('pictures of dots that never end, or show nothing, are their code', async (page) => {
    await showPictures(page, [
      ['Console', '', '', 'console.log("only this")'],
      ['Reloads', '<p>1</p>', '', 'setTimeout(() => location.reload(), 10)'],
      ['Endless', '<p>loop</p>', '', 'while (true) {}'],
      ['Loop in HTML', '<p>tag</p><script>while (true) {}</script>', '', ''],
    ])
    await pictureOf(page, 'Console').and(page.locator('[data-code*="only this"]')).waitFor()
    await pictureOf(page, 'Reloads').and(page.locator('[data-code*="reload"]')).waitFor()
    await (await drawn(page, 'Endless')).getByText('loop').waitFor()
    await (await drawn(page, 'Loop in HTML')).getByText('tag').waitFor()
  })

  scenario('a dot from a link opens with its code, and becomes a copy when edited', async (page, context) => {
    await makeDot(page, 'Shared', '<p>look</p>')
    assert.equal(await page.getByText('From a link').count(), 0)
    const stranger = await newStranger()
    try {
      const other = await stranger.newPage()
      await other.goto(page.url())
      await result(other).getByText('look').waitFor()
      await editor(other, 'HTML').waitFor()
      await other.getByText('From a link').waitFor()
      assert.equal(await other.evaluate(() => document.activeElement.ariaLabel), 'HTML code')
      await tapDivider(other)
      const [logo, key] = [other.getByRole('button', { name: 'dotsixteen, dots' }), other.getByRole('separator', { name: 'View source' })]
      const place = await logo.boundingBox()
      const { x, y } = await key.boundingBox()
      assert.ok(y === place.y && x - place.x - place.width === 8, 'the logo, and the key beside it')
      assert.equal(await other.locator('.status').isVisible(), false)
      assert.equal(await editor(other, 'HTML').count(), 0)
      assert.equal(await other.evaluate(() => Object.keys(localStorage).join()), '', 'looking keeps nothing')
      await tapDivider(other)
      assert.ok((await logo.boundingBox()).x === place.x && (await logo.boundingBox()).y < place.y, 'the logo is above the code')
      await other.getByText('From a link').waitFor()
      await editor(other, 'HTML').fill('<p>mine</p>')
      await other.getByText('Your copy').waitFor()
      await saved(other)
      await other.reload()
      await editor(other, 'HTML').waitFor() // Now it is one of their own.
      assert.equal(await other.getByText(/Your copy|From a link/).count(), 0)
    } finally {
      await stranger.close()
    }
  })

  scenario('a new dot is ready to type in, and a known one goes on where it was left', async (page) => {
    const at = () => page.evaluate(() => [document.activeElement.ariaLabel, document.activeElement.selectionStart])
    assert.deepEqual(await at(), ['HTML code', 0])
    await page.keyboard.type('<p>1</p>')
    const css = editor(page, 'CSS')
    await css.fill(Array.from({ length: 200 }, (_, i) => `/* ${i} */`).join('\n'))
    await css.evaluate((a) => a.setSelectionRange(1500, 1500))
    await saved(page)
    await page.reload()
    await result(page).getByText('1').waitFor()
    assert.deepEqual(await at(), ['CSS code', 1500])
    await page.keyboard.type('here')
    const seen = await page.locator('#css .code-lines > div', { hasText: 'here' }).evaluate((line) => {
      const [a, b] = [line, document.querySelector('.code-sheet')].map((e) => e.getBoundingClientRect())
      return a.top > b.top && a.bottom < b.bottom
    })
    assert.ok(seen, 'the line with the caret is in view')
  })

  scenario('counts the lines of code, in the bar and for each dot', async (page) => {
    const loc = page.locator('.screen .loc')
    assert.equal(await loc.textContent(), '', 'nothing for an empty dot')
    await makeDot(page, 'First', '<p>\n\n  1\n</p>\n')
    await editor(page, 'CSS').fill('p { color: red }')
    await editor(page, 'JS').fill('let a\n  \nlet b')
    await editor(page, 'README.md').fill('Not\ncode')
    await loc.getByText('6 LOC', { exact: true }).waitFor()
    await saved(page)
    await page.reload()
    await loc.getByText('6 LOC', { exact: true }).waitFor()
    await newDot(page)
    await makeDot(page, 'Second', '<p>2</p>')
    await loc.getByText('1 LOC', { exact: true }).waitFor()
    await openDots(page)
    await tile(page, 'First').getByText('6 LOC', { exact: true }).waitFor()
    await tile(page, 'Second').getByText('1 LOC', { exact: true }).waitFor()
    await page.keyboard.press('Escape')
    await search(page, 'First')
    await dots(page).getByRole('option', { name: 'First' }).getByText('6 LOC', { exact: true }).waitFor()
  })

  scenario('says when a link is long, and nothing when it is not', async (page) => {
    const status = page.locator('.status')
    await editor(page, 'HTML').fill('<p>x</p>')
    await saved(page)
    assert.equal(await status.isVisible(), false)
    await editor(page, 'CSS').evaluate((a) => {
      a.value = `/*${crypto.getRandomValues(new Uint8Array(9000)).toBase64()}*/`
      a.dispatchEvent(new InputEvent('input'))
    })
    await page.getByText(/^1\d\.\d kB link, some apps may cut it off$/).waitFor()
  })

  const field = (page) => page.getByRole('combobox', { name: 'Search dots' })
  const found = (page) => dots(page).getByRole('option').locator('.hit').allInnerTexts()
  const selected = (page) => field(page).evaluate((i) => document.getElementById(i.getAttribute('aria-activedescendant'))?.querySelector('.hit').textContent)
  scenario('the search finds dots and commands', async (page, context) => {
    await makeDot(page, 'Brave <b>otter</b>', '<p>1</p>')
    await newDot(page)
    await makeDot(page, 'Fern fork', '<p>2</p>')
    await editor(page, 'CSS').focus()
    await search(page)
    assert.deepEqual([await titles(page), await found(page)], [['Fern fork', 'Brave <b>otter</b>'], []], 'pictures first, until something is typed')
    await page.keyboard.type('>')
    assert.equal((await found(page))[0], 'New dot')
    await accessible(page)
    await page.keyboard.press('ArrowUp')
    assert.equal(await selected(page), 'Log in with AT Protocol', 'wraps around')
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('fork')
    assert.deepEqual(await found(page), ['Fork', 'Fern fork'], 'the better match first')
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('theme')
    assert.deepEqual(await found(page), ['Theme like my device', 'Light theme', 'Dark theme'])
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('>otter')
    assert.deepEqual(await found(page), [])
    await dots(page).getByText('No dot or command matches').waitFor()
    await accessible(page)
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
    await closed(page)
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'CSS code', 'the focus returns')
    assert.equal(await editor(page, 'CSS').inputValue(), '')

    await search(page, 'ott bra')
    const [other] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('ControlOrMeta+Enter')])
    await reopened(other, 'Brave <b>otter</b>')
    await editor(page, 'HTML').fill('<p>2b</p>') // Not saved yet when leaving.
    await search(page, 'otter')
    await page.keyboard.press('Enter')
    await reopened(page, 'Brave <b>otter</b>')
    await page.goBack()
    await reopened(page, 'Fern fork')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2b</p>')
  })

  scenario('the search says what it is for, and its keys', async (page) => {
    await makeDot(page, 'Fern', '<p>1</p>')
    await search(page, 'fern')
    await dots(page).getByText('Search dots and commands').click()
    await dots(page).getByText(/^(Ctrl|⌘) K$/).waitFor()
    assert.equal(await field(page).evaluate((i) => i === document.activeElement), true)
  })

  scenario('the search finds dots by their code', async (page) => {
    await makeDot(page, 'First', '<p>\n  <b title="<i>">Needle</b> in hay\n</p>')
    await newDot(page)
    await makeDot(page, 'Needles', '<p>2</p>')
    await search(page, 'needle')
    const snippet = dots(page).locator('.snippet')
    await snippet.waitFor()
    assert.equal(await snippet.innerText(), 'HTML: <b title="<i>">Needle</b> in hay')
    assert.deepEqual(await found(page), ['Needles', 'First'], 'titles first')
    assert.equal(await selected(page), 'Needles')
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('>needle')
    await dots(page).getByText('No dot or command matches').waitFor()
    await page.keyboard.press('Escape')
    // An edited dot is unpacked again.
    await editor(page, 'CSS').fill('p { color: thistle }')
    await page.waitForTimeout(500)
    await search(page, 'needles thistle')
    await dots(page).getByText('CSS: p { color: thistle }').waitFor()
  })

  scenario('the search stays as it was left for 90 seconds', async (page) => {
    await makeDot(page, 'Pine one', '<p>1</p>')
    await newDot(page)
    await makeDot(page, 'Pine two', '<p>2</p>')
    const query = () => field(page).inputValue()
    const later = (ms) => page.evaluate((ms) => { const now = Date.now; Date.now = () => now() + ms }, ms)
    const leave = async () => {
      await page.evaluate(() => sessionStorage.removeItem('palette'))
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => sessionStorage.palette)
    }
    await search(page, 'pine')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await reopened(page, 'Pine one')
    await search(page)
    assert.deepEqual([await query(), await selected(page)], ['pine', 'Pine one'], 'also after opening a dot')
    await leave()
    await later(80_000)
    await search(page)
    assert.deepEqual([await query(), await selected(page)], ['pine', 'Pine one'])
    await page.keyboard.type('>th')
    assert.equal(await query(), '>th', 'typing starts over')
    await leave()
    await later(91_000)
    await search(page)
    // Empty again, with the first row chosen.
    assert.deepEqual([await query(), await selected(page)], ['', 'New dot'])
    // The logo leads to the pictures, whatever was searched for.
    await page.keyboard.type('pine')
    await page.keyboard.press('Escape')
    await openDots(page)
    assert.equal(await query(), '')
  })

  scenario('what is typed while the search loads goes into it', async (page) => {
    await page.route('**/palette-*.js', async (route) => {
      await new Promise((done) => setTimeout(done, 500))
      await route.continue()
    })
    await page.reload()
    const html = editor(page, 'HTML')
    await html.focus()
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type('>fork')
    await dots(page).waitFor()
    assert.equal(await field(page).inputValue(), '>fork')
    await page.keyboard.press('Escape')
    assert.equal(await html.inputValue(), '')
  })

  scenario('the search runs every command', async (page) => {
    const focused = () => page.evaluate(() => document.activeElement.ariaLabel ?? document.activeElement.title)
    await leaveClipboard(page)
    await search(page, '>do')
    assert.ok(!(await found(page)).some((n) => /^(Undo|Redo)$/.test(n)), 'nothing to undo yet')
    await page.keyboard.press('ControlOrMeta+k')
    await closed(page)
    await makeDot(page, 'Tree', '<p>1</p>')
    await run(page, 'undo')
    assert.equal(await editor(page, 'HTML').inputValue(), '')
    await run(page, 'redo')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>1</p>')
    await run(page, 'tidy')
    await said(page, 'Already formatted')
    await editor(page, 'CSS').focus()
    await run(page, 'hide source')
    assert.equal(await focused(), 'View source')
    assert.equal(await editor(page, 'CSS').count(), 0)
    await run(page, 'view source')
    assert.equal(await focused(), 'CSS code', 'brings the code back')
    await openDots(page)
    await field(page).fill('dark')
    await dots(page).getByRole('option', { name: 'Dark theme' }).click()
    await said(page, 'Theme: dark')
    await settled(page)
    assert.equal(await (await openDots(page)).getByLabel('Theme').inputValue(), 'dark', 'the select below the dots follows')
    await page.getByLabel('Theme').selectOption('light')
    await settled(page)
    await page.keyboard.press('Escape')
    await run(page, 'my device')
    assert.equal(await (await openDots(page)).getByLabel('Theme').inputValue(), 'system', 'also after choosing there')
    await page.keyboard.press('Escape')
    await run(page, 'markdown')
    await page.getByRole('heading', { name: 'Copied as Markdown' }).waitFor()
    const events = [page.waitForEvent('download'), page.waitForEvent('filechooser')]
    await run(page, 'save')
    assert.equal((await events[0]).suggestedFilename(), 'Tree.html')
    await run(page, 'load')
    await events[1]
    await run(page, 'copy link')
    await page.getByRole('heading', { name: 'Link copied' }).waitFor()
    await run(page, 'rename')
    await page.keyboard.type('Oak')
    assert.equal(await page.getByLabel('Dot title').inputValue(), 'Oak')
    await run(page, 'fork')
    await said(page, 'Forked: this is now Oak 2')
    await run(page, 'new')
    await page.waitForFunction(() => !location.hash)
  })

  scenario('switching while a save is under way keeps the last edit', async (page) => {
    await makeDot(page, 'A', '<p>a</p>')
    await newDot(page)
    await makeDot(page, 'B', '<p>b</p>')
    await openDots(page)
    // Around the moment the autosave starts.
    for (const wait of [280, 298, 300, 302, 306, 320]) {
      const text = `<p>${wait}</p>`
      await page.evaluate(([text, wait]) => {
        const area = document.querySelector('#html textarea')
        area.value = text
        area.dispatchEvent(new InputEvent('input'))
        setTimeout(() => document.querySelector('#dots .dots li:last-child .tile').click(), wait)
      }, [text, wait])
      await page.waitForFunction((t) => (document.querySelector('#html textarea')?.value ?? t) !== t, text)
      const kept = await page.evaluate(() => Promise.all(Object.keys(localStorage).filter((k) => k.startsWith('dot:')).map(async (k) => {
        const bytes = Uint8Array.fromBase64(localStorage[k].slice(1), { alphabet: 'base64url' })
        return (await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).json())[1]
      })))
      assert.ok(kept.includes(text), `${wait} ms: ${kept}`)
      await openDots(page)
    }
  })

  // Written by released versions. Never change these samples: people's browsers hold data like this.
  for (const [version, stored] of Object.entries({
    'the first version': {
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
    await openDots(page)
    assert.deepEqual((await titles(page)).sort(), ['Kept', 'Newer'])
    await tile(page, 'Kept').click()
    await reopened(page, 'Kept')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>two</p>')
    await undo(page)
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>one</p>')
  })

  scenario('the dots show the build and link it to GitHub', async (page) => {
    const version = process.env.VITE_APP_VERSION || JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
    await openDots(page)
    const previewCommit = process.env.VITE_SITE === 'https://main.dotsixteen.de' && process.env.VITE_BUILD_COMMIT
    const build = previewCommit ? previewCommit.slice(0, 7) : `v${version.replace(/\.0$/, '')}`
    const link = dots(page).locator('a.version')
    await link.getByText(build, { exact: true }).waitFor()
    assert.equal(await link.textContent(), build)
    assert.equal(await link.getAttribute('href'),
      previewCommit
        ? `https://github.com/fgeierst/dotsixteen/commit/${previewCommit}`
        : `https://github.com/fgeierst/dotsixteen/releases/tag/v${version.replace(/^v/, '')}`)
    assert.equal(await dots(page).getByRole('link', { name: 'Changelog' }).count(), 0)
  })

  scenario('the theme follows the device, or is light or dark', async (page) => {
    const background = () => page.evaluate(() => getComputedStyle(document.querySelector('#app')).backgroundColor)
    const [LIGHT, DARK] = ['rgb(201, 204, 203)', 'rgb(18, 19, 20)']
    const theme = page.getByLabel('Theme')
    const choose = async (label) => {
      await theme.selectOption({ label })
      await settled(page)
    }
    await page.emulateMedia({ colorScheme: 'dark' })
    assert.equal(await background(), DARK, 'follows the device')
    await openDots(page)
    assert.equal(await theme.inputValue(), 'system')
    await choose('Light')
    assert.equal(await background(), LIGHT)
    await page.reload()
    await openDots(page)
    assert.equal(await theme.inputValue(), 'light')
    assert.equal(await background(), LIGHT, 'is remembered')
    await page.emulateMedia({ colorScheme: 'light' })
    await accessible(page)
    // By keyboard.
    await theme.focus()
    await page.keyboard.press('d')
    await settled(page)
    assert.equal(await background(), DARK)
    await choose('Like my device')
    assert.equal(await background(), LIGHT)
    assert.equal(await page.evaluate(() => localStorage.theme), undefined)
  })

  scenario('nothing moves for people who prefer that', async (page) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const shown = await page.getByRole('separator').evaluate((b) => (b.click(), [document.querySelector('main').dataset.view, document.activeViewTransition]))
    assert.deepEqual(shown, ['result', null])
    await tapDivider(page)
    await openDots(page)
    assert.equal(await dots(page).evaluate((e) => getComputedStyle(e).transitionDuration), '0s')
    assert.equal(await dots(page).locator('li').first().evaluate((e) => getComputedStyle(e).animationName), 'none')
  })

  scenario('says where the dots are kept, and where this comes from', async (page) => {
    await makeDot(page, 'One', '<p>1</p>')
    await openDots(page)
    await dots(page).getByRole('region', { name: 'Dots' }).getByText('Kept only in this browser').waitFor()
    assert.equal(await dots(page).getByRole('link', { name: 'GitHub' }).getAttribute('href'), 'https://github.com/fgeierst/dotsixteen')
  })

  scenario('a dot can be deleted, and brought back until the dots are closed', async (page) => {
    await makeDot(page, 'First', '<p>1</p>')
    await editor(page, 'HTML').fill('<p>1b</p>')
    await saved(page)
    await newDot(page)
    await makeDot(page, 'Second', '<p>2</p>')
    await newDot(page)
    await makeDot(page, 'Third', '<p>3</p>')
    const stored = () => page.evaluate(() => Object.keys(localStorage).filter((k) => /^(dot|undo):/.test(k)).length)
    const before = await stored()
    await openDots(page)
    await remove(page, 'Second').click()
    assert.deepEqual(await titles(page), ['Third', 'First'])
    assert.ok(await stored() < before)
    await accessible(page)
    await page.keyboard.press('Enter') // The focus is on Undo.
    assert.deepEqual(await titles(page), ['Third', 'Second', 'First'])
    assert.equal(await stored(), before)
    // The next row comes under the pointer.
    await remove(page, 'Second').dblclick()
    await page.waitForTimeout(600)
    assert.deepEqual(await titles(page), ['Third', 'First'], 'a double click deletes one')
    await remove(page, 'First').click()
    // Undo goes back one by one.
    await dots(page).getByRole('button', { name: 'Undo deleting First' }).click()
    await dots(page).getByRole('button', { name: 'Undo deleting Second' }).click()
    assert.deepEqual(await titles(page), ['Third', 'Second', 'First'])
    await remove(page, 'Second').click()
    await page.keyboard.press('Escape')
    await openDots(page)
    assert.deepEqual(await titles(page), ['Third', 'First'])
    await remove(page, 'First').click()
    await dots(page).getByRole('button', { name: 'Undo deleting First' }).click()
    await tile(page, 'First').click()
    await reopened(page, 'First')
    await undo(page)
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>1</p>', 'with its undo steps')
  })

  scenario('another dot grows out of its picture, and a new one comes from below, but not with the keyboard', async (page) => {
    const from = () => page.evaluate(() => document.querySelector('#app').dataset.from)
    await makeDot(page, 'First', '<p>1</p>')
    await openDots(page)
    await dots(page).locator('.tile', { hasText: 'New dot' }).click()
    await page.waitForFunction(() => document.querySelector('.title')?.value !== 'First' && document.querySelector('#html textarea'))
    assert.equal(await from(), 'translateY(100%)')
    await openDots(page)
    await tile(page, 'First').click()
    await reopened(page, 'First')
    assert.match(await from(), /^translate\(.+px,.+px\)scale\(0\.\d+\)$/)
    await page.reload()
    await reopened(page, 'First')
    assert.equal(await from(), '', 'only once')
    await page.keyboard.press('ControlOrMeta+k')
    await dots(page).waitFor()
    await page.keyboard.type('New dot')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelector('.title')?.value !== 'First' && document.querySelector('#html textarea'))
    assert.equal(await from(), '')
  })

  scenario('after a key nothing moves, after a click it does, from every way in', async (page) => {
    await makeDot(page, 'Oak', '<p>1</p>')
    await page.evaluate(() => {
      window.pages = 0
      const start = document.startViewTransition
      document.startViewTransition = function (...args) {
        pages++
        return start.apply(this, args)
      }
    })
    const pages = () => page.evaluate(() => pages)
    const still = (selector) => page.locator(selector).evaluate((el) => el.hasAttribute('data-still'))
    // A dialog, where the focus is the same either way.
    await editor(page, 'HTML').focus()
    await page.locator('.copy').click()
    await page.locator('.more[open]').waitFor()
    assert.equal(await still('.more'), false)
    await page.keyboard.press('Escape')
    assert.equal(await still('.more'), true, 'closing too')
    await page.locator('.copy').press('Enter')
    await page.locator('.more[open]').waitFor()
    assert.equal(await still('.more'), true)
    await page.keyboard.press('Escape')
    // The page.
    await page.keyboard.press('ControlOrMeta+u')
    await page.keyboard.press('ControlOrMeta+u')
    await (await openDots(page)).getByRole('combobox', { name: 'Search dots and commands' }).fill('>dark')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.documentElement.style.colorScheme === 'dark')
    assert.equal(await pages(), 0)
    await page.getByRole('separator').click()
    assert.equal(await pages(), 1)
    await page.getByRole('separator').click()
    // A fork from its row is there at once, and a key goes on to it.
    await openDots(page)
    await dots(page).getByRole('button', { name: 'Fork', exact: true }).click()
    await page.waitForFunction(() => document.querySelector('.title').value === 'Oak 2')
    assert.equal(await dots(page).locator('.dots li').count(), 2, 'seen twice')
    await page.keyboard.press('Shift')
    await dots(page).waitFor({ state: 'hidden' })
    // A result of the search grows as a row of the list does.
    await openDots(page)
    await page.keyboard.type('oak')
    await dots(page).getByRole('option', { name: /^Oak(?! 2)/ }).click()
    await reopened(page, 'Oak')
    assert.match(await page.evaluate(() => document.querySelector('#app').dataset.from), /scale/)
  })

  for (const by of ['its row', 'the search']) scenario(`deleting the dot that is open, by ${by}, leads to a new one, and Back returns`, async (page) => {
    await makeDot(page, 'Other', '<p>1</p>')
    await newDot(page)
    await makeDot(page, 'Gone', '<p>2</p>')
    await editor(page, 'HTML').fill('<p>2b</p>') // Not saved yet: that must not bring it back.
    if (by === 'its row') {
      await openDots(page)
      await remove(page, 'Gone').click()
    } else {
      await search(page, '>delete')
      await page.keyboard.press('Enter')
    }
    await page.waitForFunction(() => !location.hash && document.querySelector('.title')?.value !== 'Gone')
    await openDots(page)
    assert.deepEqual(await titles(page), ['Other'])
    await page.keyboard.press('Escape')
    await page.goBack()
    await reopened(page, 'Gone')
    await result(page).getByText('2b').waitFor()
  })

  scenario('the commands used last are above the dots', async (page) => {
    const commands = () => dots(page).locator('.commands .tile .text').allInnerTexts()
    await openDots(page)
    assert.deepEqual(await commands(), ['New dot', 'Copy link', 'Format code', 'Save as HTML'], 'common ones at first')
    await page.keyboard.press('Escape')
    await run(page, 'dark')
    await run(page, 'rename')
    await openDots(page)
    assert.deepEqual(await commands(), ['New dot', 'Rename this dot', 'Dark theme', 'Copy link'])
    await tile(page, 'Dark theme').click()
    await said(page, 'Theme: dark')
    await page.reload()
    await openDots(page)
    assert.deepEqual(await commands(), ['New dot', 'Dark theme', 'Rename this dot', 'Copy link'])
  })

  scenario('a fork counts up the last number in the title', async (page) => {
    for (const [title, next] of [['Tree 9', 'Tree 10'], ['Level 3 of 7, hard', 'Level 3 of 8, hard'], ['Take 007', 'Take 008'], ['', 'Untitled 2']]) {
      await makeDot(page, title, `<p>${next}</p>`)
      await fork(page, next)
    }
  })

  scenario('a fork is a copy of its own, and begins its own steps', async (page) => {
    await makeDot(page, 'Tree', '<p>1</p>')
    await editor(page, 'HTML').fill('<p>2</p>') // Not saved yet when forking.
    await fork(page, 'Tree 2')
    await page.waitForFunction(() => document.querySelector('.knob').ariaValueText === '0 of 0 steps')
    await undo(page)
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2</p>')
    await editor(page, 'HTML').fill('<p>branch</p>')
    assert.equal(await time(page).getAttribute('aria-valuetext'), '1 of 1 steps')
    await saved(page)
    await fork(page, 'Tree 3')
    await openDots(page)
    assert.deepEqual(await titles(page), ['Tree 3', 'Tree 2', 'Tree'])
    await page.keyboard.press('Escape')
    await page.goBack()
    await reopened(page, 'Tree 2')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>branch</p>')
    await page.goBack()
    await reopened(page, 'Tree')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2</p>')
    await undo(page)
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
    await openDots(other)
    assert.deepEqual(await titles(other), ['Linked'])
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
    await openDots(page)
    const names = await titles(page)
    assert.match(names[0], /^Three/)
    assert.ok(!names.some((n) => n.startsWith('One')), names.join())
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError') } }))
    await page.goto(srv.url)
    await editor(page, 'HTML').fill('<p>still works</p>')
    await saved(page)
    await (await openDots(page)).getByText('Dots you edit show up here').waitFor()
  })

  scenario('Tab accepts a suggestion; Escape, Tab still leaves', async (page) => {
    const css = await write(page, 'CSS', 'p {\n  |\n}', 'backgr')
    const list = page.getByRole('listbox', { name: 'Suggestions' })
    await list.waitFor()
    const active = () => css.evaluate((a) => document.getElementById(a.getAttribute('aria-activedescendant'))?.textContent)
    assert.equal(await active(), 'background')
    await accessible(page)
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

  // Where, the letters typed, and what must be among the suggestions, or with `!` must not.
  const suggestions = {
    HTML: [
      ['|', '<input type="ch', 'checkbox'],
      ['|', '<button type="su', 'submit', '!submenu'],
      ["<input type='|'>", 'ch', 'checkbox'],
      ['<input type=|>', 'ch', 'checkbox'],
      ['|', '<form method="di', 'dialog'],
      ['|', '<button popo', 'popovertarget'],
      ['|', '<img load', 'loading'],
      ['|', '<p load', '!loading'],
      ['|', '<p oncl', 'onclick'],
      ['|', '<p aria-', 'aria-label', 'aria-hidden'],
      ['<p constructor="|">', 'de', '!default'],
      ['<!-- |', 'cl', '!class'],
    ],
    CSS: [
      ['|', 'a { display: fl', 'flex', '!flexbox'],
      ['a { &:hover { color: red }\n  display: |\n}', 'fl', 'flex'],
      ['a { color: |; }', 'reb', 'rebeccapurple'],
      ['a { text-shadow: 0 0 |; }', 'reb', 'rebeccapurple'],
      ['a { overflow: |; }', 'cl', 'clip'],
      ['a { white-space: |; }', 'no', 'nowrap', '!none'],
      ['a { align-items: |; }', 'sa', 'safe'],
      ['a { transform: |; }', 'ro', 'rotate()', '!round'],
      ['a { animation-name: |; }', 're', 'revert', '!red', '!repeat'],
      ['@font-face { font-display: |; }', 'sw', 'swap'],
      ['a { font: 12px/1.5 |; }', 'sa', 'sans-serif'],
      ['a { grid-area: 1 / |; }', 'sp', 'span'],
      ['/* a; b */ a { constructor: |; }', 'de', '!default'],
      ['a { color: red } a:|', 'ho', 'hover'],
      ['a { &:| }', 'ho', 'hover'],
      ['li:|', 'nth', 'nth-child()'],
      ['p::|', 'be', 'before'],
      ['a { color: red }\n@|', 'med', 'media'],
      ['a { border-rad| }', 'i', 'border-radius'],
      [':root { --accent: red } a { color: var(|) }', '--ac', '--accent'],
      ['|', '.spec', 'special-card'],
    ],
    JS: [
      ['const ctx = canvas.getContext("2d")\nctx.|', 'clearR', 'clearRect'],
      ['const el = document.querySelector("#stage")\nel.|', 'getCont', 'getContext'],
      ['const ball = { speed: 1, radius: 4 }\nball.|', 'ra', 'radius'],
      ['const audio = new AudioContext()\naudio.|', 'createOsc', 'createOscillator'],
      ['const $a = new Map()\n$a.|', 'ge', 'get', '!getContext'],
      ['const mine = new Mine()\nmine.|', 'app', 'append'],
      ['new IntersectionObserver((entries) => {\n  entries[0].|\n})', 'isInt', 'isIntersecting'],
      ['canvas.addEventListener("pointerdown", (event) => event.|)', 'pointerT', 'pointerType'],
      ['document.querySelector("#|")', 'st', 'stage'],
      ['document.body.style.|', 'backgroundC', 'backgroundColor'],
      ['document.querySelector("#stage").getContext("webgl").|', 'ARRAY_B', 'ARRAY_BUFFER'],
    ],
  }
  const offered = (page) => page.locator('.code-suggestions:popover-open [role=option]').allTextContents()
  /** Types come from a worker, so a moment after the list. `!name`: must not be there. */
  const offers = async (page, expected, message = '') => {
    let options
    const wrong = async () => {
      options = await offered(page)
      return expected.find((word) => options.includes(word.replace('!', '')) === word.startsWith('!'))
    }
    for (const end = Date.now() + 5000; await wrong() && Date.now() < end;) await page.waitForTimeout(20)
    assert.equal(await wrong(), undefined, `${message}: ${options}`)
  }
  for (const [name, cases] of Object.entries(suggestions)) scenario(`suggests what fits in ${name}`, async (page) => {
    if (name !== 'HTML') await editor(page, 'HTML').fill('<canvas id="stage" class="special-card"></canvas>')
    for (const [start, text, ...expected] of cases) {
      await write(page, name, start, text)
      await offers(page, expected, `after ${text} in ${start}`)
    }
  })

  scenario('suggests by type in JS, and loads the types only for that editor', async (page, context) => {
    const loaded = []
    context.on('request', (r) => { if (/types-/.test(r.url())) loaded.push(r.url()) })
    await write(page, 'HTML', '<input id="name">|', '')
    await write(page, 'CSS', 'a { | }', 'col')
    assert.deepEqual(loaded, [])
    const js = await write(page, 'JS', 'const list = [1].map((n) => ({ zebra: n, label: "" }))\nlist[0]|', '.z')
    await offers(page, ['zebra'])
    assert.equal((await offered(page)).length, 1, 'nothing but what the object has')
    await page.keyboard.press('Tab')
    assert.match(await js.inputValue(), /list\[0\]\.zebra$/)
    await page.keyboard.type('.toF')
    await offers(page, ['toFixed'])
    // What is not there is guessed, as without types.
    await write(page, 'JS', 'const list = []\nlist|', '.app')
    await offers(page, ['append'])
    await write(page, 'JS', 'const field = document.querySelector("#name")\nfield|', '.sel')
    await offers(page, ['select', 'selectionStart'])
    assert.equal(loaded.length, 1)
  })

  scenario('without the types, suggestions are guesses, and work the same', async (page, context) => {
    await context.route(/types-/, (route) => route.abort())
    await write(page, 'JS', 'const list = [1]\nlist|', '.pus')
    await offers(page, ['push'])
    await page.keyboard.press('Tab')
    assert.match(await editor(page, 'JS').inputValue(), /list\.push$/)
  })

  scenario('types that arrive late keep the chosen suggestion', async (page, context) => {
    const arrive = Promise.withResolvers()
    await context.route(/types-/, async (route) => {
      await arrive.promise
      await route.continue()
    })
    await write(page, 'JS', 'const words = new Set()\nwords|', '.ad')
    const guesses = await offered(page)
    assert.ok(guesses.includes('add') && guesses.length > 1, String(guesses))
    for (let i = 0; i < guesses.indexOf('add'); i++) await page.keyboard.press('ArrowDown')
    arrive.resolve()
    await offers(page, ['add', ...guesses.filter((g) => g !== 'add').map((g) => `!${g}`)])
    assert.equal(await page.locator('.code-suggestions [aria-selected=true]').textContent(), 'add')
  })

  scenario('a suggestion with an argument leaves the caret in it', async (page) => {
    const css = await write(page, 'CSS', 'li:| { }', 'nth-c')
    await page.keyboard.press('Tab')
    await page.keyboard.type('2')
    assert.equal(await css.inputValue(), 'li:nth-child(2) { }')
    await write(page, 'CSS', 'li:|(3) { }', 'nth-c')
    await page.keyboard.press('Tab')
    assert.equal(await css.inputValue(), 'li:nth-child(3) { }')
  })

  scenario('suggests quickly after a long inlined image', async (page) => {
    const html = await write(page, 'HTML', `<img src="data:image/png;base64,${'A'.repeat(100_000)}" |>`, '')
    const ms = await html.evaluate((area) => {
      const start = performance.now()
      for (const letter of 'load') {
        area.setRangeText(letter, area.selectionStart, area.selectionEnd, 'end')
        area.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: letter }))
      }
      return performance.now() - start
    })
    await page.getByRole('option', { name: 'loading' }).waitFor()
    assert.ok(ms < 1000, `${ms} ms`)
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
    assert.equal(await after('CSS', 'p {\n  |\n}', 'm10+nonsense5'), 'p {\n  m10+nonsense5  |\n}')
    assert.equal(await after('JS', '|', 'ul>li'), 'ul>li  |')
  })

  const word = (page) => page.locator('#css .word').boundingBox()
  const list = (page) => page.getByRole('listbox').boundingBox()
  for (const [device, options] of [['a desktop', {}], ['a tablet', { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true }]]) scenario(`on ${device} the suggestions are at the word, wherever it is`, async (page) => {
    await write(page, 'CSS', 'p {\n  |\n}', 'bo')
    await page.getByRole('listbox').waitFor()
    await settled(page)
    let [at, box] = [await word(page), await list(page)]
    assert.ok(Math.abs(box.x - at.x) < 2 && Math.abs(box.y - at.y - at.height) < 2, 'below it')
    // At the bottom of the window there is only room above it.
    await page.keyboard.press('Escape')
    await write(page, 'CSS', `${'p {}\n'.repeat(60)}p {\n  |\n}\n`, 'b')
    await page.locator('#css .code-lines > div', { hasText: /^ +b$/ }).waitFor() // Scrolled to, and painted.
    await page.keyboard.type('o')
    await page.getByRole('listbox').waitFor()
    await page.locator('.code-sheet').evaluate((e) => {
      const { bottom } = document.querySelector('#css .word').getBoundingClientRect()
      e.scrollTop -= innerHeight - bottom - 60
    })
    await settled(page)
    ;[at, box] = [await word(page), await list(page)]
    assert.ok(Math.abs(box.x - at.x) < 2 && Math.abs(box.y + box.height - at.y) < 2, `above it: ${JSON.stringify([at, box])}`)
  }, options)

  scenario('on a phone the suggestions take the place of the symbols, and cover no code', async (page) => {
    await editor(page, 'CSS').focus()
    await keyboard(page, 330)
    await write(page, 'CSS', 'p {\n  |\n}', 'bo')
    await page.getByRole('listbox').waitFor()
    await settled(page)
    const [keys, box, sheet] = [await page.locator('.keys').boundingBox(), await list(page), await page.locator('.code-sheet').boundingBox()]
    assert.ok(Math.abs(box.x - keys.x) < 2 && Math.abs(box.y - keys.y) < 2)
    assert.ok(box.y >= sheet.y + sheet.height)
    await page.getByRole('option').nth(1).click()
    assert.match(await editor(page, 'CSS').inputValue(), /border-block/)
  }, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  scenario('a click elsewhere closes the suggestions', async (page) => {
    const js = editor(page, 'JS')
    await js.fill('keep this\nline two\n')
    await completing(js)
    await js.press(endOfText)
    await js.pressSequentially('cons', { delay: 30 })
    await page.getByRole('listbox').waitFor()
    await js.click({ position: { x: 200, y: 5 } }) // Past the end of the first line, regardless of font metrics.
    await page.getByRole('listbox').waitFor({ state: 'hidden' })
    await page.keyboard.press('Tab') // Must not replace what lies between the caret and the word.
    assert.equal(await js.inputValue(), 'keep this  \nline two\ncons')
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
      const copy = [...document.querySelectorAll('button')].find((b) => b.ariaLabel === 'Copy link')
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
    await fork(page, 'Start 2')
    await page.evaluate(() => {
      const area = document.querySelector('#html textarea')
      area.value = '<p>last edit</p>'
      area.dispatchEvent(new InputEvent('input'))
      history.back()
    })
    await reopened(page, 'Start')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>original</p>')
    await openDots(page)
    await tile(page, 'Start 2').click()
    await reopened(page, 'Start 2')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>last edit</p>')
  })

  scenario('announces what was asked for, and nothing else', async (page) => {
    await editor(page, 'HTML').fill('<b>x</b>')
    await saved(page)
    assert.deepEqual(await page.evaluate(() => window.spoken), [])
    await page.getByRole('button', { name: 'Copy link' }).click()
    await page.getByText('Link copied!').waitFor()
    assert.deepEqual(await page.evaluate(() => window.spoken), ['Link copied!'])
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()).then((link) => link.split('&steps=')[0]), page.url())
  })

  const htmlFile = (text, name = 'page.html', mimeType = 'text/html') => ({ name, mimeType, buffer: Buffer.from(text) })
  const load = async (page, file) => {
    const chooser = page.waitForEvent('filechooser')
    await run(page, 'open html')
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
    await openDots(page)
    assert.deepEqual(await titles(page), ['Café & more', 'Before'])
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
    await tapDivider(other)
    await load(other, htmlFile('<p>loaded</p>', 'my file.htm'))
    await reopened(other, 'my file')
    await editor(other, 'HTML').fill('<p>edited</p>')
    await load(other, htmlFile('<p>third</p>', 'third.html'))
    await reopened(other, 'third')
    await openDots(other)
    assert.deepEqual(await titles(other), ['third', 'my file', 'Shared'])
    await tile(other, 'my file').click()
    await reopened(other, 'my file')
    assert.equal((await panes(other))[0], '<p>edited</p>')
  })

  scenario('a dropped file loads, and other files do not', async (page) => {
    const drop = (name, type) => page.locator('main').evaluate((area, [name, type]) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File(['<b>dropped</b><style>b { top: 0 }</style>'], name, { type }))
      const send = (type) => area.dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }))
      const taken = !send('dragover')
      const shown = document.documentElement.hasAttribute('data-dropping')
      return [taken, shown, !send('drop'), document.documentElement.hasAttribute('data-dropping')]
    }, [name, type])
    await openDots(page) // Problems are said in the bar, so this has to make room.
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
      await run(page, 'save')
      const file = await download
      return [file.suggestedFilename(), readFileSync(await file.path(), 'utf8')]
    }
    const code = ['<p id="x">\n  Grüße 👋 <br/>\n</p>', 'p { color: rgb(1, 2, 3) }\n\nb {}', 'x.append(" </script> `ok`")\n\n// two']
    await page.getByLabel('Dot title').fill('A/B: <b> & c')
    for (const [i, name] of ['HTML', 'CSS', 'JS'].entries()) await editor(page, name).fill(code[i])
    const [name, text] = await save()
    assert.equal(name, 'A-B- -b- & c.html')
    await said(page, `Saved as ${name}`)
    const alone = await page.context().newPage()
    await alone.setContent(text)
    assert.equal(await alone.locator('p').innerText(), 'Grüße 👋\n</script> `ok`')
    assert.equal(await alone.title(), 'A/B: <b> & c')
    await alone.close()
    await newDot(page)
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

  scenario('a README is kept with the dot, and is not part of the page', async (page) => {
    const text = '# Hello\n\nSays `hi`. </script> <!-- <script>\n\n    as it is'
    await editor(page, 'JS').fill('document.body.append(performance.timeOrigin)')
    await saved(page)
    const four = await page.evaluate(() => location.hash)
    const ran = await result(page).locator('body').innerText()
    await editor(page, 'README.md').fill(text)
    await saved(page)
    assert.equal(await result(page).locator('body').innerText(), ran, 'nothing runs again')
    await page.reload()
    assert.equal(await editor(page, 'README.md').inputValue(), text)
    await undo(page)
    await saved(page)
    assert.equal(await page.evaluate(() => location.hash), four, 'without a README the link is as it always was')
    await editor(page, 'README.md').fill(text)
    await saved(page)
    await catchCopies(page)
    await run(page, 'markdown')
    await page.getByText('Copied as Markdown').waitFor()
    assert.ok((await page.evaluate(() => window.copied)).startsWith(`${text}\n\n\`\`\`html\n`))
    const [download] = await Promise.all([page.waitForEvent('download'), run(page, 'save')])
    const path = await download.path()
    assert.ok(readFileSync(path, 'utf8').startsWith('<!doctype html>'))
    await editor(page, 'README.md').fill('other')
    await load(page, htmlFile(readFileSync(path)))
    await page.waitForFunction((t) => document.querySelector('#md textarea')?.value === t, text)
    assert.equal(await editor(page, 'JS').inputValue(), 'document.body.append(performance.timeOrigin)')
  })

  scenario('copies three Markdown code blocks', async (page) => {
    await editor(page, 'HTML').fill('<p>x</p>')
    await editor(page, 'JS').fill('// ```\nlet a')
    await catchCopies(page)
    await run(page, 'markdown')
    await page.getByText('Copied as Markdown').waitFor()
    assert.equal(await page.evaluate(() => window.copied), '```html\n<p>x</p>\n```\n\n```css\n\n```\n\n````js\n// ```\nlet a\n````\n')
  })

  scenario('copying the link offers other ways to share, by keyboard and on small screens too', async (page, context) => {
    await catchCopies(page)
    await makeDot(page, 'Tree', '<p>1</p>')
    const copy = page.getByRole('button', { name: /^Cop(y link|ied)$/ })
    const more = page.getByRole('dialog', { name: 'Link copied!' })
    await copy.press('Enter')
    await more.waitFor()
    assert.equal(await page.evaluate(() => window.copied.split('&steps=')[0]), page.url(), 'the link is copied at once')
    assert.equal(await copy.getAttribute('aria-label'), 'Copied')
    assert.ok(await more.evaluate((e) => e.matches(':modal')))
    assert.ok(await more.getByRole('button', { name: 'Close' }).evaluate((b) => b === document.activeElement), 'the focus is on what does no harm')
    await accessible(page)
    for (const name of ['In your browser', 'Public', 'Open result in a new tab', 'Save as HTML', 'Copy as Markdown']) {
      await page.keyboard.press('Tab')
      const at = await more.locator('a, button', { hasText: name }).evaluate((b) => [b === document.activeElement, b.getBoundingClientRect().left >= 0, b.getBoundingClientRect().right <= innerWidth])
      assert.deepEqual(at, [true, true, true], name)
    }
    await page.keyboard.press('Enter')
    await page.getByRole('heading', { name: 'Copied as Markdown' }).waitFor()
    assert.match(await page.evaluate(() => window.copied), /^```html/)
    await page.keyboard.press('Escape')
    assert.equal(await page.getByRole('heading', { name: 'Copied as Markdown' }).count(), 0)
    assert.equal(await copy.getAttribute('aria-label'), 'Copy link')
    assert.ok(await copy.evaluate((b) => b === document.activeElement), 'the focus returns')
    await copy.click()
    const [download] = await Promise.all([page.waitForEvent('download'), more.getByRole('button', { name: 'Save as HTML' }).click()])
    assert.equal(download.suggestedFilename(), 'Tree.html')
    await copy.click()
    const [tab] = await Promise.all([context.waitForEvent('page'), more.getByRole('link', { name: 'Open result in a new tab' }).click()])
    await result(tab).getByText('1').waitFor()
  }, { viewport: { width: 320, height: 700 } })

  scenario('the dots have their first row chosen, and the arrow keys move through them', async (page) => {
    await page.keyboard.press('ControlOrMeta+k')
    await page.locator('#dots[open] .tile').first().waitFor()
    const chosen = () => page.locator('#dots [data-selected]').evaluateAll((all) => all.map((e) => [...document.querySelectorAll('#dots .tile')].indexOf(e)))
    assert.deepEqual(await chosen(), [0])
    await page.keyboard.press('ArrowDown')
    assert.deepEqual(await chosen(), [1])
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    assert.deepEqual(await chosen(), [await page.locator('#dots .tile').count() - 1], 'around')
    await page.keyboard.type('new')
    assert.deepEqual(await chosen(), [])
  })

  scenario('all ways to share can be reached in the smallest window', async (page) => {
    await leaveClipboard(page)
    await page.locator('.copy').press('Enter')
    const more = page.getByRole('dialog', { name: 'Link copied!' })
    await more.waitFor()
    await settled(page)
    for (const name of ['In your browser', 'Public', 'Open result in a new tab', 'Save as HTML', 'Copy as Markdown']) {
      await page.keyboard.press('Tab')
      const [focused, top, bottom, height] = await more.locator('a, button', { hasText: name }).evaluate((b) => [b === document.activeElement, b.getBoundingClientRect().top, b.getBoundingClientRect().bottom, innerHeight])
      assert.ok(focused && top >= 0 && bottom <= height, `${name}: ${top} to ${bottom}`)
    }
  }, { viewport: { width: 320, height: 256 } })

  const openPreview = async (page, context) => {
    const [tab] = await Promise.all([context.waitForEvent('page'), run(page, 'open result')])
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

  scenario('what the browser shows around the page has the color of the app, or in a preview tab of the dot', async (page, context) => {
    const tinted = (page, color) => page.waitForFunction((c) => {
      const { content } = document.querySelector('[name=theme-color]')
      return content === c && getComputedStyle(document.body).backgroundColor === c
    }, color, { timeout: 5000 })
    const light = 'rgb(201, 204, 203)'
    const dark = 'rgb(18, 19, 20)'
    await tinted(page, light)
    await page.emulateMedia({ colorScheme: 'dark' })
    await tinted(page, dark)
    await run(page, 'theme: light')
    await tinted(page, light)
    await run(page, 'theme: dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.reload()
    await tinted(page, dark)

    await editor(page, 'CSS').fill('body { background: rgb(1, 2, 3) }')
    const tab = await openPreview(page, context)
    await tinted(tab, 'rgb(1, 2, 3)')
    // The root goes before the body, and white is behind both.
    await editor(page, 'CSS').fill('html { background: rgb(0 0 0 / 0.2) } body { background: red }')
    await tinted(tab, 'rgb(204, 204, 204)')
    // By a script, long after it has painted.
    await editor(page, 'JS').fill('setTimeout(() => (document.documentElement.style.background = "lime"), 700)')
    await tinted(tab, 'rgb(0, 255, 0)')
    // Not a color.
    await editor(page, 'JS').fill('setTimeout(() => parent.postMessage({ background: "url(x)" }, "*"), 100)')
    await tinted(tab, 'rgb(255, 255, 255)')
    await tinted(page, dark)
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
    await fork(page, 'Start 2')
    await editor(page, 'HTML').fill('<p>three</p>')
    await result(tab).getByText('three').waitFor()
    assert.notEqual(tab.url(), before)
    assert.equal(tab.url(), await page.evaluate(() => `${location.origin}/#view=${history.state.id}`))
    await tab.waitForFunction(() => document.title === 'Start 2 · Preview')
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
    const stranger = await newStranger()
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
    await accessible(tab)
    await page.goBack()
    await result(tab).getByText('one').waitFor()
    assert.equal(await tab.getByText(NO_EDITOR).count(), 0)
  })

  for (const colorScheme of ['light', 'dark']) for (const width of [1280, 320]) {
    scenario(`fits the screen (${colorScheme}, ${width}px)`, async (page) => {
      await editor(page, 'CSS').focus()
      await accessible(page)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling')
      await makeDot(page, 'One', '<p>1</p>')
      await openDots(page)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling')
    }, { colorScheme, viewport: { width, height: 700 } })
  }
})
