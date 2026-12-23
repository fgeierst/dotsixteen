// Whether people can use the app who do not see it, do not use a mouse, speak to it, zoom in, or need high contrast.
// What a screen reader makes of it is not tested: only what it gets, which is the accessible names and ariaNotify.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe } from 'node:test'
import { accessible, choose, createScenarios, drawer, editor, leaveClipboard, makeDot, openDrawer, openPalette, palette, press, reopened, result, saved, settled, spoken, write } from './harness.mjs'

/** Where the focus is, by its accessible name. Fails if a keyboard user could not tell: focus lost, off screen, covered or not marked. */
async function whereAmI(page) {
  await settled(page)
  const { name, problems } = await page.evaluate(() => {
    const el = document.activeElement
    if (!el || el === document.body) return { problems: ['the focus is lost'] }
    const problems = []
    const name = el.tagName === 'IFRAME' ? `Inside ${el.title}` : el.ariaLabel || el.labels?.[0]?.firstChild.textContent.trim() || el.textContent.trim() || el.querySelector('img')?.alt || el.title
    if (!name) problems.push('no name')
    const { left, top, right, bottom } = el.getBoundingClientRect()
    const [x1, y1, x2, y2] = [Math.max(0, left), Math.max(0, top), Math.min(innerWidth, right), Math.min(innerHeight, bottom)]
    if (x2 <= x1 || y2 <= y1) problems.push('off screen')
    else {
      const hit = document.elementFromPoint((x1 + x2) / 2, (y1 + y2) / 2)
      if (!el.contains(hit) && !hit?.contains(el)) problems.push(`covered by ${hit?.outerHTML.slice(0, 80)}`)
    }
    const marked = [el, el.closest('.pane'), el.closest('.field')].some((e) => {
      const { outlineStyle, outlineWidth } = e ? getComputedStyle(e) : {}
      return outlineStyle && outlineStyle !== 'none' && parseFloat(outlineWidth) >= 1
    })
    if (!marked) problems.push('no focus indicator')
    return { name, problems }
  })
  assert.deepEqual(problems, [], `at ${name}`)
  return name
}

/** Presses keys, and checks after each that the focus is somewhere sensible. Returns where it ended. */
async function keys(page, ...pressed) {
  let at
  for (const key of pressed) {
    await page.keyboard.press(key)
    at = await whereAmI(page)
  }
  return at
}

/** Tabs to a control as a person would, without knowing the way. */
async function tabTo(page, name, key = 'Tab') {
  const passed = []
  for (let i = 0; i < 40; i++) {
    const at = await keys(page, key)
    if (at === name) return
    passed.push(at)
    // The way out of an editor.
    if (/^(HTML|CSS|JS) code$/.test(at)) await page.keyboard.press('Escape')
  }
  assert.fail(`${name} is not reachable, only ${passed.join(', ')}`)
}

const lastSpoken = async (page) => (await spoken(page)).at(-1)
const quiet = (page) => page.evaluate(() => { window.spoken.length = window.urgent.length = 0 })
const isWithin = (page, locator) => locator.evaluate((e) => {
  const { left, top, right, bottom } = e.getBoundingClientRect()
  return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight
})
/** Two recent dots, and the second is open. */
const twoDots = async (page) => {
  await makeDot(page, 'First', '<p>1</p>')
  await page.getByRole('link', { name: 'New dot' }).click()
  await page.waitForFunction(() => !location.hash)
  await makeDot(page, 'Second', '<p class="special">2</p>')
}

/** Everything the app can show. */
const VIEWS = {
  'a new dot': async () => {},
  'an editor with code': async (page) => {
    await editor(page, 'HTML').fill('<!-- c --><p class="x">1</p>')
    await editor(page, 'CSS').fill('/* c */ p { color: red; margin: 1px }')
    await editor(page, 'JS').fill('// c\nconst a = "x" + f(1)')
  },
  'the way out of an editor': async (page) => { await editor(page, 'JS').press('Escape') },
  'a skip link': async (page) => { await page.keyboard.press('Tab') },
  'the focus in the result': async (page) => { await page.locator('iframe:not([inert])').focus() },
  'suggestions': async (page) => {
    await write(page, 'CSS', 'p {\n  |\n}', 'backg')
    await page.getByRole('listbox').waitFor()
  },
  'the menu to start': (page) => press(page, 'More ways to start'),
  'the menu to share': (page) => press(page, 'More ways to share'),
  'an empty drawer': openDrawer,
  'a drawer with dots': async (page) => { await twoDots(page); await openDrawer(page) },
  'the list of themes': async (page) => { await openDrawer(page); await page.getByLabel('Theme').press('Enter') },
  'the palette': async (page) => { await twoDots(page); await openPalette(page) },
  'the palette, with code found': async (page) => {
    await twoDots(page)
    await openPalette(page, 'special')
    await palette(page).locator('.snippet').waitFor()
  },
  'the palette, with nothing found': (page) => openPalette(page, 'zzz'),
  'collapsed panes': async (page) => { await press(page, 'CSS'); await press(page, 'Result') },
  'all panes collapsed': async (page) => { for (const name of ['HTML', 'CSS', 'JS', 'Result']) await press(page, name) },
  'a problem': async (page) => {
    await editor(page, 'JS').fill('while (true) {}')
    await page.getByText('Stopped a loop').waitFor()
  },
}

const MODES = {
  light: { colorScheme: 'light' },
  dark: { colorScheme: 'dark' },
  'high contrast, dark': { forcedColors: 'active', colorScheme: 'dark' },
  'high contrast, light': { forcedColors: 'active', colorScheme: 'light' },
  'more contrast': { contrast: 'more' },
  // What a window of 1280 by 1024 has left.
  'zoomed to 200%': { viewport: { width: 640, height: 512 } },
  'zoomed to 400%': { viewport: { width: 320, height: 256 } },
}

describe('accessibility', { concurrency: 4 }, () => {
  const { scenario } = createScenarios()

  for (const [mode, options] of Object.entries(MODES)) for (const [view, open] of Object.entries(VIEWS)) scenario(`${view} (${mode})`, async (page) => {
    await open(page)
    await accessible(page)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling')
    const dialog = page.locator('dialog[open]')
    if (await dialog.count()) assert.ok(await isWithin(page, dialog), 'the dialog fits')
  }, options)

  describe('by keyboard', () => {
    const STOPS = ['Skip to HTML', 'Skip to CSS', 'Skip to JS', 'Skip to Result', 'dotfivepen, recent dots', 'Dot title', 'Undo', 'Redo', 'Search and commands', 'New dot', 'More ways to start', 'Preview', 'Copy link', 'More ways to share', 'HTML', 'HTML code', 'Resize HTML', 'CSS', 'CSS code', 'Resize CSS', 'JS', 'JS code', 'Resize editors', 'Result', 'Inside Result']

    for (const [mode, options] of Object.entries({ 'at normal size': {}, 'in high contrast': MODES['high contrast, dark'], 'zoomed to 400%': MODES['zoomed to 400%'] })) scenario(`Tab goes through everything and back, ${mode}`, async (page) => {
      // Dividers are not there when the panes are in one column.
      const stops = STOPS.filter((s) => options.viewport ? !s.startsWith('Resize') : true)
      const walk = async (key, count) => {
        const names = []
        for (let i = 0; i < count; i++) {
          names.push(await keys(page, key))
          if (names.at(-1).endsWith(' code')) await page.keyboard.press('Escape')
        }
        return names
      }
      assert.deepEqual(await walk('Tab', stops.length), stops)
      assert.deepEqual(await walk('Shift+Tab', stops.length - 1), stops.slice(0, -1).reverse())
    }, options)

    scenario('write a dot, name it and copy its link', async (page) => {
      await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { window.copied = text } })
      await keys(page, 'Tab')
      assert.equal(await keys(page, 'Enter'), 'HTML code')
      await page.keyboard.type('<b>hello')
      await tabTo(page, 'Dot title', 'Shift+Tab')
      await page.keyboard.press('Control+a')
      await page.keyboard.type('By hand')
      await tabTo(page, 'Copy link')
      await page.keyboard.press('Enter')
      await page.getByText('Link copied').waitFor()
      assert.equal(await whereAmI(page), 'Copy link')
      assert.equal(await lastSpoken(page), 'Link copied')
      const link = await page.evaluate(() => window.copied)
      await page.goto('about:blank')
      await page.goto(link)
      await reopened(page, 'By hand')
      await result(page).getByText('hello').waitFor()
    })

    scenario('an editor says how to leave it, to everyone', async (page) => {
      const hint = () => page.locator('#js .pane-head').evaluate((e) => getComputedStyle(e, '::after').content)
      await editor(page, 'JS').focus()
      assert.match(await hint(), /Esc, then Tab to leave/)
      assert.equal(await editor(page, 'JS').evaluate((e) => document.getElementById(e.getAttribute('aria-describedby')).textContent), 'Press Escape, then Tab to leave the editor')
      // Someone who only wanted to pass by.
      await keys(page, 'Shift+Tab')
      assert.equal(await lastSpoken(page), 'Press Escape, then Tab to leave the editor')
      await keys(page, 'Tab')
      assert.equal(await lastSpoken(page), 'Indented. Press Escape, then Tab to leave the editor')
      await keys(page, 'Tab')
      assert.equal(await lastSpoken(page), 'Indented', 'once is enough')
      await keys(page, 'Escape')
      assert.equal(await lastSpoken(page), 'Tab now leaves the editor')
      assert.match(await hint(), /Tab leaves now/)
      await page.keyboard.type('x')
      assert.match(await hint(), /Esc, then Tab/, 'no longer')
      assert.equal(await keys(page, 'Escape', 'Tab'), 'Resize editors')
      assert.equal(await hint(), 'none')
    })

    scenario('undo and redo, up to the last step', async (page) => {
      const css = await write(page, 'CSS', '|', 'p')
      await keys(page, 'Control+z')
      assert.equal(await lastSpoken(page), 'Undone in CSS: p removed')
      await keys(page, 'Control+z')
      assert.equal(await lastSpoken(page), 'Nothing to undo')
      await page.keyboard.press('Escape')
      await tabTo(page, 'Redo', 'Shift+Tab')
      assert.equal(await keys(page, 'Enter', 'Enter'), 'Redo')
      assert.equal(await css.inputValue(), 'p')
      assert.equal(await lastSpoken(page), 'Nothing to redo')
    })

    scenario('accept, choose and dismiss suggestions', async (page) => {
      const css = await write(page, 'CSS', 'p {\n  |\n}', 'backg')
      await page.getByRole('listbox').waitFor()
      await quiet(page)
      const active = () => css.evaluate((a) => document.getElementById(a.getAttribute('aria-activedescendant'))?.textContent)
      await css.evaluate((a) => {
        window.changes = 0
        new MutationObserver((l) => (window.changes += l.length)).observe(a, { attributeFilter: ['aria-activedescendant'] })
      })
      await page.keyboard.type('r')
      assert.equal(await active(), 'background')
      assert.equal(await page.evaluate(() => window.changes), 0, 'the same suggestion is not read out after every letter')
      await keys(page, 'ArrowDown')
      assert.equal(await active(), 'background-attachment')
      assert.equal(await keys(page, 'Tab'), 'CSS code')
      assert.deepEqual(await spoken(page), ['background-attachment inserted'])
      await write(page, 'HTML', '|', 'ul>li*2')
      await keys(page, 'Tab')
      assert.equal(await lastSpoken(page), 'Expanded to 4 lines')
    })

    scenario('fork, save and copy from the menus', async (page) => {
      await makeDot(page, 'Tree', '<p>1</p>')
      await leaveClipboard(page)
      const chevron = page.getByRole('button', { name: 'More ways to start' })
      await chevron.focus()
      assert.equal(await keys(page, 'Enter', 'Tab'), 'Fork')
      assert.equal(await keys(page, 'Enter'), 'More ways to start')
      await page.getByText('Forked').waitFor()
      assert.equal(await lastSpoken(page), 'Forked: this is now Tree (fork)')
      await tabTo(page, 'More ways to share')
      const download = page.waitForEvent('download')
      assert.equal(await keys(page, 'Enter', 'Tab'), 'Save as HTML')
      assert.equal(await keys(page, 'Enter'), 'More ways to share')
      await download
      await page.getByText('Saved as').waitFor()
      assert.equal(await lastSpoken(page), 'Saved as Tree (fork).html')
      assert.equal(await keys(page, 'Enter', 'Tab', 'Tab'), 'Copy as Markdown')
      await keys(page, 'Enter')
      await page.getByText('Copied as Markdown').waitFor()
      assert.equal(await lastSpoken(page), 'Copied as Markdown')
    })

    scenario('a menu closes when Tab leaves it, and does not cover what comes next', async (page) => {
      await page.getByRole('button', { name: 'More ways to start' }).focus()
      assert.equal(await keys(page, 'Enter', 'Tab', 'Tab'), 'Load HTML file…')
      assert.equal(await keys(page, 'Tab'), 'Preview')
      assert.equal(await page.locator('.menu:popover-open').count(), 0)
      // By mouse, the button still closes it.
      const chevron = page.getByRole('button', { name: 'More ways to start' })
      await chevron.click()
      await page.keyboard.press('Tab')
      await chevron.click()
      assert.equal(await page.locator('.menu:popover-open').count(), 0)
    })

    scenario('load a file', async (page) => {
      page.on('filechooser', () => {}) // Playwright takes a moment to start listening, so not just before the key.
      await page.getByRole('button', { name: 'More ways to start' }).focus()
      await keys(page, 'Enter', 'Tab', 'Tab')
      const chooser = page.waitForEvent('filechooser')
      await page.keyboard.press('Enter')
      const file = (name, mimeType) => ({ name, mimeType, buffer: Buffer.from('<p>x</p>') })
      await (await chooser).setFiles(file('photo.png', 'image/png'))
      await page.getByText('Not loaded').waitFor()
      assert.equal(await lastSpoken(page), 'Not loaded: this is not an HTML file')
      assert.equal(await whereAmI(page), 'More ways to start')
      await keys(page, 'Enter', 'Tab', 'Tab')
      const again = page.waitForEvent('filechooser')
      await page.keyboard.press('Enter')
      await (await again).setFiles(file('mine.html', 'text/html'))
      await reopened(page, 'mine')
      assert.equal(await page.title(), 'mine · dotfivepen', 'the title tells what has opened')
    })

    scenario('go back to an earlier dot in the drawer', async (page) => {
      await twoDots(page)
      await page.getByRole('button', { name: 'dotfivepen, recent dots' }).focus()
      assert.equal(await keys(page, 'Enter'), 'Close')
      assert.equal(await keys(page, 'Escape'), 'dotfivepen, recent dots')
      assert.match(await keys(page, 'Enter', 'Tab'), /^Second/)
      assert.match(await keys(page, 'Tab'), /^First/)
      await page.keyboard.press('Enter')
      await reopened(page, 'First')
      assert.equal(await page.title(), 'First · dotfivepen')
    })

    scenario('switch the theme in the drawer', async (page) => {
      await page.getByRole('button', { name: 'dotfivepen, recent dots' }).focus()
      assert.equal(await keys(page, 'Enter', 'Tab'), 'Theme')
      await page.keyboard.press('Enter')
      await page.keyboard.press('End')
      await page.keyboard.press('Enter')
      assert.equal(await whereAmI(page), 'Theme')
      assert.equal(await page.evaluate(() => localStorage.theme), 'dark')
      assert.deepEqual(await spoken(page), [], 'the select says it itself')
    })

    scenario('collapse, expand and resize panes', async (page) => {
      await page.getByRole('button', { name: 'CSS', exact: true }).focus()
      assert.equal(await keys(page, 'Enter'), 'CSS')
      assert.deepEqual(await spoken(page), [], 'the button says it itself')
      assert.equal(await keys(page, 'Tab'), 'JS', 'one divider is enough around a collapsed pane')
      await page.getByRole('button', { name: 'CSS', exact: true }).press('Enter')
      await settled(page)
      await page.getByRole('separator', { name: 'Resize HTML' }).focus()
      assert.equal(await keys(page, 'ArrowDown'), 'Resize HTML')
      const row = page.getByRole('separator', { name: 'Resize HTML' })
      assert.equal(await row.getAttribute('aria-valuetext'), '55%')
      await keys(page, 'Home')
      assert.equal(await row.getAttribute('aria-valuetext'), '10%')
    })

    scenario('enter the result, use it, and stay there when it reloads', async (page) => {
      await editor(page, 'HTML').fill('<button>one</button><button>two</button>')
      await editor(page, 'JS').fill('document.body.dataset.ran = Date.now()')
      await result(page).locator('[data-ran]').waitFor()
      await page.getByRole('button', { name: 'Result', exact: true }).focus()
      assert.equal(await keys(page, 'Tab'), 'Inside Result')
      assert.equal(await result(page).getByText('one').evaluate((b) => b === document.activeElement), true)
      const ran = await result(page).locator('body').getAttribute('data-ran')
      await editor(page, 'JS').evaluate((a) => { a.value += ';'; a.dispatchEvent(new InputEvent('input')) })
      await result(page).locator(`[data-ran]:not([data-ran="${ran}"])`).waitFor()
      assert.equal(await whereAmI(page), 'Inside Result')
      // In pixels, because the iframe covers most outlines: the frame must show at the bottom edge too.
      const { x, y, width, height } = await page.getByRole('region', { name: 'Result', exact: true }).boundingBox()
      const edge = () => page.screenshot({ clip: { x: x + width / 2, y: y + height - 2, width: 20, height: 2 } }).then((png) => png.toString('base64'))
      const focused = await edge()
      await tabTo(page, 'Result', 'Shift+Tab')
      assert.notEqual(await edge(), focused, 'the focus shows all around')
      assert.equal(await page.locator('[data-focused]').count(), 0)
    })

    scenario('the palette gives the focus back, wherever it was', async (page) => {
      const back = async (from) => {
        await openPalette(page)
        assert.equal(await whereAmI(page), 'Search dots and commands')
        assert.equal(await keys(page, 'Escape'), from)
      }
      await editor(page, 'CSS').focus()
      await back('CSS code')
      await page.getByRole('button', { name: 'More ways to share' }).focus()
      await keys(page, 'Enter', 'Tab')
      await back('More ways to share')
      await page.getByRole('button', { name: 'dotfivepen, recent dots' }).focus()
      await keys(page, 'Enter')
      await back('dotfivepen, recent dots')
      // The way to its button for closing is short.
      await openPalette(page)
      assert.equal(await keys(page, 'Tab'), 'Close Esc')
      assert.equal(await keys(page, 'Enter'), 'dotfivepen, recent dots')
    })

    scenario('the palette collapses the pane with the focus without losing it', async (page) => {
      const run = async (query) => {
        await openPalette(page, `>${query}`)
        await page.keyboard.press('Enter')
        await palette(page).waitFor({ state: 'hidden' })
        return whereAmI(page)
      }
      await editor(page, 'CSS').focus()
      assert.equal(await run('collapse css'), 'CSS')
      assert.deepEqual((await spoken(page)).filter((m) => /collapsed/.test(m)), [], 'the focused button says it')
      assert.equal(await run('collapse js'), 'CSS')
      assert.equal(await lastSpoken(page), 'JS collapsed', 'out of sight, so in words')
      assert.equal(await run('expand js'), 'CSS')
      assert.equal(await lastSpoken(page), 'JS expanded')
      await page.getByRole('separator', { name: 'Resize HTML' }).focus()
      assert.equal(await run('collapse html'), 'HTML', 'the divider goes as well')
      await page.locator('iframe:not([inert])').focus()
      await page.getByRole('button', { name: 'Result', exact: true }).evaluate((b) => b.click())
      assert.equal(await whereAmI(page), 'Result')
    })

    scenario('open a dot in a new tab from the palette', async (page, context) => {
      await twoDots(page)
      await editor(page, 'HTML').focus()
      await openPalette(page)
      const field = palette(page).getByRole('combobox')
      assert.match(await field.evaluate((i) => document.getElementById(i.getAttribute('aria-describedby')).textContent), /^(Control|Command) Enter opens a dot in a new tab$/)
      await page.keyboard.type('first')
      const [other] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('Control+Enter')])
      await reopened(other, 'First')
      assert.equal(await whereAmI(page), 'HTML code')
    })

    scenario('open the preview', async (page, context) => {
      await editor(page, 'HTML').fill('<button>go</button>')
      await tabTo(page, 'Preview', 'Shift+Tab')
      const [tab] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('Enter')])
      await result(tab).getByText('go').waitFor()
      assert.match(await tab.title(), /· Preview$/)
      await tab.keyboard.press('Tab')
      assert.equal(await result(tab).getByText('go').evaluate((b) => b === document.activeElement), true)
    })
  })

  describe('spoken', () => {
    scenario('a closing tag that adds itself', async (page) => {
      const html = await write(page, 'HTML', '|', '<p>a')
      assert.equal(await html.inputValue(), '<p>a</p>')
      assert.deepEqual(await spoken(page), ['</p> added'])
    })

    scenario('commenting out, both ways', async (page) => {
      await write(page, 'JS', 'a()\nb()|', '')
      await keys(page, 'Control+/')
      assert.equal(await lastSpoken(page), 'Commented out')
      await keys(page, 'Control+/')
      assert.equal(await lastSpoken(page), 'Uncommented')
      await keys(page, 'Control+a', 'Tab')
      assert.equal(await lastSpoken(page), 'Indented')
      await keys(page, 'Shift+Tab')
      assert.equal(await lastSpoken(page), 'Outdented')
    })

    scenario('undo tells what changed, but does not read out long code', async (page) => {
      await editor(page, 'JS').fill('one\ntwo\nthree')
      await editor(page, 'JS').fill('one\ntwo\nfour')
      await press(page, 'Undo')
      assert.equal(await lastSpoken(page), 'Undone in JS: four removed, three added')
      await press(page, 'Undo')
      assert.equal(await lastSpoken(page), 'Undone in JS: 3 lines removed')
      await editor(page, 'JS').fill('x'.repeat(100))
      await press(page, 'Undo')
      assert.equal(await lastSpoken(page), 'Undone in JS: 100 characters removed')
      await page.getByText('Undone in JS', { exact: true }).waitFor() // Shown shorter: the change is in sight.
    })

    scenario('a stopped loop: again when the script changes, not with every other edit', async (page) => {
      const loops = async () => (await spoken(page)).filter((m) => m === 'Stopped a loop that ran too long').length
      const shown = page.getByText('Stopped a loop')
      await editor(page, 'JS').fill('while (true) {}')
      await shown.waitFor()
      assert.equal(await loops(), 1)
      await editor(page, 'HTML').fill('<p>words</p>')
      await shown.waitFor({ state: 'detached' })
      await shown.waitFor()
      assert.equal(await loops(), 1, 'still shown, but no news')
      await editor(page, 'JS').fill('while (1) {}')
      await shown.waitFor({ state: 'detached' })
      await shown.waitFor()
      assert.equal(await loops(), 2, 'the answer to a try to fix it')
    })

    scenario('a dot too large to save: at once, once, and when it is over', async (page) => {
      const TOO_LARGE = 'Not saved: this dot is too large for a link'
      await leaveClipboard(page)
      const add = (text) => editor(page, 'HTML').evaluate((a, text) => { a.value += text; a.dispatchEvent(new InputEvent('input')) }, text)
      await editor(page, 'CSS').evaluate((a) => {
        const noise = Array.from({ length: 40 }, () => crypto.getRandomValues(new Uint8Array(30_000)).toBase64()).join('')
        a.value = `/*${noise}*/`
        a.dispatchEvent(new InputEvent('input'))
      })
      const shown = page.getByText(TOO_LARGE)
      await shown.waitFor()
      assert.deepEqual(await page.evaluate(() => window.urgent), [TOO_LARGE], 'over what is being read')
      await add('a')
      await shown.waitFor({ state: 'detached' })
      await shown.waitFor()
      assert.deepEqual(await spoken(page), [TOO_LARGE], 'not after every pause in typing')
      await press(page, 'Copy link')
      await page.waitForFunction(() => window.spoken.length > 1)
      assert.deepEqual(await spoken(page), [TOO_LARGE, TOO_LARGE], 'but once when asked')
      await editor(page, 'CSS').evaluate((a) => { a.value = ''; a.dispatchEvent(new InputEvent('input')) })
      await saved(page)
      assert.equal(await lastSpoken(page), 'Saved in the link again')
      await add('b')
      await page.waitForTimeout(600)
      assert.equal((await spoken(page)).length, 3)
    })

    scenario('a long link, when it is copied', async (page) => {
      await leaveClipboard(page)
      await editor(page, 'CSS').evaluate((a) => {
        a.value = `/*${crypto.getRandomValues(new Uint8Array(9000)).toBase64()}*/`
        a.dispatchEvent(new InputEvent('input'))
      })
      await page.getByText('some apps may cut it off').waitFor()
      await press(page, 'Copy link')
      await page.getByText('Link copied').waitFor()
      assert.deepEqual(await spoken(page), ['Link copied. It is long: some apps may cut it off'])
    })

    scenario('how many results there are, in a pause', async (page) => {
      await makeDot(page, 'Fern', '<p>1</p>')
      await openPalette(page, '>theme')
      await page.waitForFunction(() => window.spoken.length)
      assert.deepEqual(await spoken(page), ['3 results'])
      await page.keyboard.type(': dark')
      await page.waitForFunction(() => window.spoken.length > 1)
      assert.equal(await lastSpoken(page), '1 result')
      await page.keyboard.type('zz')
      await palette(page).getByRole('status').getByText('Nothing matches').waitFor()
      await page.waitForTimeout(1000)
      assert.equal((await spoken(page)).length, 2, 'the status says it when there are none')
      await page.keyboard.press('Control+a')
      await page.keyboard.type('>t')
      await page.keyboard.press('Escape')
      await page.waitForTimeout(1000)
      assert.equal((await spoken(page)).length, 2, 'nor after it has closed')
    })

    scenario('a damaged link, over the title of the page', async (page) => {
      assert.deepEqual(await page.evaluate(() => window.urgent), ['This link is damaged, so here is a new dot'])
    }, { path: '/#dot=1garbage' })

    scenario('a preview that loses and finds its editor', async (page, context) => {
      await makeDot(page, 'Lost', '<p>here</p>')
      const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: 'Preview' }).click()])
      await result(tab).getByText('here').waitFor()
      assert.deepEqual(await spoken(tab), [])
      const url = page.url()
      await page.goto('about:blank')
      await tab.reload()
      await tab.getByRole('heading', { name: 'This preview needs its editor' }).waitFor()
      assert.deepEqual(await spoken(tab), ['This preview needs its editor'])
      await page.goto(url)
      await result(page).getByText('here').waitFor()
      await tab.waitForTimeout(300)
      // The editor does not call out by itself; the preview asks, or hears the next run.
      await editor(page, 'JS').fill('document.body.append("!")')
      await result(tab).getByText('!').waitFor()
      assert.equal(await lastSpoken(tab), 'Now showing Lost')
    })
  })

  describe('by voice', () => {
    /** Voice control finds a control by its name, and presses it with nothing but a click event. */
    const say = (page, name, role = 'button') => page.getByRole(role, { name, exact: true }).first().evaluate((e) => e.click())

    scenario('every control has a name of its own', async (page) => {
      for (const open of [async () => {}, openDrawer]) {
        await open(page)
        const names = await page.evaluate(() => {
          const scope = document.querySelector('dialog[open]') ?? document
          return [...scope.querySelectorAll('button, a, input, select, textarea')].filter((e) => e.checkVisibility()).map((e) => e.ariaLabel || e.labels?.[0]?.firstChild.textContent.trim() || e.textContent.trim() || e.querySelector('img')?.alt)
        })
        assert.ok(names.every(Boolean))
        assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [])
      }
    })

    scenario('a suggestion can be clicked', async (page) => {
      const css = await write(page, 'CSS', 'p {\n  |\n}', 'backg')
      await page.getByRole('listbox').waitFor()
      await say(page, 'background-color', 'option')
      assert.equal(await css.inputValue(), 'p {\n  background-color: ;\n}')
      assert.equal(await whereAmI(page), 'CSS code')
    })

    scenario('a press on a suggestion can be taken back', async (page) => {
      const css = await write(page, 'CSS', 'p {\n  |\n}', 'backg')
      await page.getByRole('option', { name: 'background-color' }).hover()
      await page.mouse.down()
      await page.mouse.move(900, 600)
      await page.mouse.up()
      assert.equal(await css.inputValue(), 'p {\n  backg\n}')
    })

    scenario('panes resize without dragging', async (page) => {
      const height = (name) => page.getByRole('region', { name, exact: true }).evaluate((e) => e.offsetHeight)
      for (const name of ['HTML', 'CSS', 'JS']) {
        const before = await height(name)
        await say(page, 'Search and commands')
        await palette(page).waitFor()
        await say(page, `Enlarge ${name}`, 'option')
        await palette(page).waitFor({ state: 'hidden' })
        assert.ok(await height(name) > before * 1.05, name)
        assert.equal(await lastSpoken(page), `${name} enlarged`)
      }
      const width = () => page.getByRole('region', { name: 'Result', exact: true }).evaluate((e) => e.offsetWidth)
      const before = await width()
      await openPalette(page, '>enlarge result')
      await page.keyboard.press('Enter')
      assert.ok(await width() > before * 1.1)
      // Not offered when it could not do anything.
      await press(page, 'Result')
      await openPalette(page, '>enlarge')
      assert.deepEqual(await palette(page).getByRole('option').allInnerTexts(), ['Enlarge HTML', 'Enlarge CSS', 'Enlarge JS'])
    })

    scenario('menus, the drawer and the palette', async (page) => {
      await makeDot(page, 'Tree', '<p>1</p>')
      await say(page, 'More ways to start')
      await say(page, 'Fork')
      await page.getByText('Forked').waitFor()
      await say(page, 'dotfivepen, recent dots')
      await drawer(page).waitFor()
      await say(page, 'Close')
      await drawer(page).waitFor({ state: 'hidden' })
      await say(page, 'Search and commands')
      await palette(page).waitFor()
      await say(page, 'Theme: dark', 'option')
      await page.getByText('Theme: dark').first().waitFor()
    })
  })

  describe('zoomed in', () => {
    for (const height of [256, 300, 420, 500, 560, 700]) scenario(`the palette fits a window ${height}px high`, async (page) => {
      await openPalette(page)
      assert.ok(await isWithin(page, palette(page)))
      await page.keyboard.press('ArrowUp')
      assert.ok(await isWithin(page, palette(page).locator('[aria-selected=true]')), 'the last command')
    }, { viewport: { width: 640, height } })

    scenario('the selected suggestion is always in sight', async (page) => {
      await write(page, 'CSS', 'p {\n  |\n}', 'backg')
      const options = page.getByRole('option')
      await options.first().waitFor()
      for (let i = 0; i < await options.count(); i++) {
        const selected = page.locator('.code-suggestions [aria-selected=true]')
        const [inside, inList] = await selected.evaluate((e) => {
          const [own, list] = [e, e.parentElement].map((x) => x.getBoundingClientRect())
          return [own.top >= -1 && own.bottom <= innerHeight + 1, own.top >= list.top - 1 && own.bottom <= list.bottom + 1]
        })
        assert.deepEqual([inside, inList], [true, true], await selected.innerText())
        await page.keyboard.press('ArrowDown')
      }
    }, MODES['zoomed to 400%'])

    scenario('nothing is cut off with more space between letters and lines', async (page) => {
      // The values of WCAG 1.4.12.
      await page.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important }' })
      await editor(page, 'HTML').fill('<p>one</p>\n<p>two</p>\n<p>three</p>')
      const cut = () => page.evaluate(() => [...document.querySelectorAll('button, a.button, h2, .status, .pane-head')].filter((e) => e.checkVisibility() && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)).map((e) => e.outerHTML.slice(0, 80)))
      assert.deepEqual(await cut(), [])
      await openDrawer(page)
      assert.deepEqual(await cut(), [])
    }, { viewport: { width: 640, height: 512 } })
  })

  describe('in high contrast', () => {
    scenario('dividers, disabled buttons and selections can be told apart', async (page) => {
      const style = (locator, name) => locator.evaluate((e, name) => getComputedStyle(e)[name], name)
      const [ground] = [await style(page.locator('body'), 'backgroundColor')]
      for (const divider of await page.getByRole('separator').all()) assert.notEqual(await style(divider, 'backgroundColor'), ground)
      const [undo, search] = ['Undo', 'Search and commands'].map((name) => page.getByRole('button', { name }))
      assert.notEqual(await style(undo, 'color'), await style(search, 'color'), 'looks disabled')
      await write(page, 'CSS', 'p {\n  |\n}', 'backg')
      await page.getByRole('listbox').waitFor()
      const [on, off] = [page.locator('.code-suggestions [aria-selected=true]'), page.locator('.code-suggestions [aria-selected=false]').first()]
      assert.notEqual(await style(on, 'outlineStyle'), await style(off, 'outlineStyle'))
      await openPalette(page)
      assert.notEqual(await style(palette(page).locator('[aria-selected=true]'), 'outlineStyle'), await style(palette(page).locator('[aria-selected=false]').first(), 'outlineStyle'))
    }, MODES['high contrast, dark'])

    scenario('code shows once, in the colors of the system', async (page) => {
      await editor(page, 'HTML').fill('<p>x</p>')
      assert.equal(await page.locator('#html .code-lines').evaluate((e) => getComputedStyle(e).visibility), 'hidden')
      const [text, ground] = await editor(page, 'HTML').evaluate((a) => [getComputedStyle(a).color, getComputedStyle(document.body).backgroundColor])
      assert.notEqual(text, ground)
      assert.doesNotMatch(text, /^rgba/, 'not transparent')
    }, MODES['high contrast, light'])
  })
})
