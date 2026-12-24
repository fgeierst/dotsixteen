// Whether people can use the app who do not see it, do not use a mouse, speak to it, zoom in, or need high contrast.
// What a screen reader makes of it is not tested: only what it gets, which is the accessible names and ariaNotify.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe } from 'node:test'
import { accessible, closed, createScenarios, dots, editor, keyboard, leaveClipboard, makeDot, newDot, openDots, press, reopened, result, run, said, saved, search, settled, spoken, tile, write } from './harness.mjs'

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
    const outlined = [el, el.querySelector('.picture'), el.closest('.preview')].some((e) => {
      const { outlineStyle, outlineWidth } = e ? getComputedStyle(e) : {}
      return outlineStyle && outlineStyle !== 'none' && parseFloat(outlineWidth) >= 1
    })
    // The editors and the search have no frame: their text cursor shows it.
    const cursor = el.matches('.code textarea, #dots input') && getComputedStyle(el).caretColor
    const marked = outlined || (cursor && !/^rgba\(.*, 0\)$/.test(cursor))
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

/** Opens the dots with the logo. */
const byLogo = async (page) => {
  await page.getByRole('button', { name: 'dotfivepen, dots' }).focus()
  await page.keyboard.press('Enter')
  await dots(page).waitFor()
  return whereAmI(page)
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
  await newDot(page)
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
  'Tab that leaves the editors': async (page) => { await editor(page, 'CSS').press('Control+m') },
  'a skip link': async (page) => { await page.keyboard.press('Tab') },
  'the focus in the result': async (page) => { await page.locator('iframe:not([inert])').focus() },
  'suggestions': async (page) => {
    await write(page, 'CSS', 'p {\n  |\n}', 'backg')
    await page.getByRole('listbox').waitFor()
  },
  'what follows on copying the link': async (page) => {
    await leaveClipboard(page)
    await press(page, 'Copy link')
    await page.getByRole('region', { name: 'Link copied' }).waitFor()
  },
  'no dots yet': openDots,
  'the dots': async (page) => {
    await twoDots(page)
    await openDots(page)
    await dots(page).locator('iframe').nth(1).waitFor()
  },
  'the end of the dots': async (page) => { await openDots(page); await page.getByLabel('Theme').focus() },
  'the search, with commands': (page) => search(page, '>'),
  'the search, for a line': (page) => search(page, ':1'),
  'the help with keys': async (page) => {
    await run(page, 'help with keys')
    await page.getByRole('dialog', { name: 'Help with keys' }).waitFor()
  },
  'the search, with code found': async (page) => {
    await twoDots(page)
    await search(page, 'special')
    await dots(page).locator('.snippet').waitFor()
  },
  'the search, with nothing found': (page) => search(page, 'zzz'),
  'the result alone': (page) => press(page, 'Result'),
  'a dot from a link': async (page) => {
    await makeDot(page, 'Shared', '<p>1</p>')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await page.getByText('From a link').waitFor()
  },
  'the help for an on-screen keyboard': async (page) => {
    await editor(page, 'CSS').focus()
    await keyboard(page, 125)
  },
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
    const STOPS = ['Skip to HTML', 'Skip to CSS', 'Skip to JS', 'Skip to Result', 'HTML code', 'CSS code', 'JS code', 'Resize code and result', 'Inside Result', 'dotfivepen, dots', 'Dot title', 'HTML', 'CSS', 'JS', 'Result', 'Copy link']

    for (const [mode, options] of Object.entries({ 'at normal size': {}, 'in high contrast': MODES['high contrast, dark'], 'zoomed to 400%': MODES['zoomed to 400%'] })) scenario(`Tab goes through everything and back, ${mode}`, async (page) => {
      const walk = async (key, count) => {
        const names = []
        for (let i = 0; i < count; i++) {
          names.push(await keys(page, key))
          if (names.at(-1).endsWith(' code')) await page.keyboard.press('Escape')
        }
        return names
      }
      // A new dot is ready to type in. This starts at the top.
      await page.getByRole('button', { name: STOPS[0] }).focus()
      assert.deepEqual(await walk('Tab', STOPS.length - 1), STOPS.slice(1))
      assert.deepEqual(await walk('Shift+Tab', STOPS.length - 1), STOPS.slice(0, -1).reverse())
    }, options)

    scenario('write a dot, name it and copy its link', async (page) => {
      await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { window.copied = text } })
      assert.equal(await whereAmI(page), 'HTML code', 'ready to type')
      await page.keyboard.type('<b>hello')
      await page.keyboard.press('Escape')
      await tabTo(page, 'Dot title')
      await page.keyboard.press('Control+a')
      await page.keyboard.type('By hand')
      await tabTo(page, 'Copy link')
      await page.keyboard.press('Enter')
      await page.getByText('Link copied').waitFor()
      assert.equal(await whereAmI(page), 'Copied')
      assert.equal(await lastSpoken(page), 'Link copied')
      const link = await page.evaluate(() => window.copied)
      await page.goto('about:blank')
      await page.goto(link)
      await reopened(page, 'By hand')
      await result(page).getByText('hello').waitFor()
    })

    scenario('an editor says how to leave it, to everyone', async (page) => {
      const hint = () => page.locator('#js h2').evaluate((e) => getComputedStyle(e, '::after').content)
      await editor(page, 'JS').focus()
      assert.match(await hint(), /Esc, then Tab to leave/)
      assert.equal(await editor(page, 'JS').evaluate((e) => document.getElementById(e.getAttribute('aria-describedby')).textContent), 'Press Escape, then Tab to leave the editor')
      // Someone who only wanted to pass by.
      await keys(page, 'Shift+Tab')
      const wayOut = 'Press Escape, then Tab to leave the editor. Control M: Tab always leaves'
      assert.equal(await lastSpoken(page), wayOut)
      await quiet(page)
      await keys(page, 'Tab', 'Tab')
      assert.deepEqual(await spoken(page), [wayOut], 'once is enough')
      await keys(page, 'Escape')
      assert.equal(await lastSpoken(page), 'Tab now leaves the editor')
      assert.match(await hint(), /Tab leaves now/)
      await page.keyboard.type('x')
      assert.match(await hint(), /Esc, then Tab/, 'no longer')
      assert.equal(await keys(page, 'Escape', 'Tab'), 'Resize code and result')
      assert.equal(await hint(), 'none')
    })

    scenario('Ctrl M lets Tab leave every editor, until pressed again, also after a reload', async (page) => {
      const heading = () => page.locator('#css h2').evaluate((e) => getComputedStyle(e, '::after').content)
      const described = () => editor(page, 'CSS').evaluate((e) => document.getElementById(e.getAttribute('aria-describedby')).textContent)
      await editor(page, 'HTML').focus()
      await keys(page, 'Control+m')
      assert.equal(await lastSpoken(page), 'Tab moves the focus')
      assert.equal(await keys(page, 'Tab'), 'CSS code')
      assert.match(await heading(), /Tab leaves. Ctrl M: indents/)
      assert.equal(await described(), 'Tab leaves the editor. Control M: Tab indents')
      await page.keyboard.type('a {')
      assert.equal(await keys(page, 'Tab', 'Tab'), 'Resize code and result', 'also after typing')
      assert.equal(await keys(page, 'Shift+Tab', 'Shift+Tab'), 'CSS code')
      assert.equal(await editor(page, 'CSS').inputValue(), 'a {}')
      await quiet(page)
      await keys(page, 'Escape')
      assert.deepEqual(await spoken(page), [], 'nothing new')
      await saved(page)
      await page.reload()
      await editor(page, 'CSS').focus()
      assert.equal(await keys(page, 'Tab'), 'JS code')
      await keys(page, 'Control+m')
      assert.equal(await lastSpoken(page), 'Tab indents')
      assert.equal(await keys(page, 'Tab'), 'JS code')
      assert.equal(await editor(page, 'JS').inputValue(), '  ')
      assert.equal(await described(), 'Press Escape, then Tab to leave the editor')
    })

    scenario('Tab leaves past open suggestions too', async (page) => {
      const css = await write(page, 'CSS', 'p {\n  |\n}', 'backg')
      await page.getByRole('listbox').waitFor()
      await keys(page, 'Control+m')
      await page.keyboard.type('r')
      await page.getByRole('listbox').waitFor()
      assert.equal(await keys(page, 'Tab'), 'JS code')
      assert.equal(await css.inputValue(), 'p {\n  backgr\n}')
      assert.equal(await page.getByRole('listbox').count(), 0)
    })

    scenario('ask for suggestions, and only get them when asked for', async (page) => {
      const list = page.getByRole('listbox', { name: 'Suggestions' })
      const js = await write(page, 'JS', 'let a\n|', 'con')
      await list.waitFor()
      await run(page, 'suggestions only when')
      assert.equal(await lastSpoken(page), 'Suggestions open with Control Space')
      await js.evaluate((a) => a.setSelectionRange(a.value.length, a.value.length))
      await page.keyboard.type('s')
      await page.waitForTimeout(200)
      assert.equal(await list.count(), 0)
      await keys(page, 'ArrowUp')
      assert.equal(await js.evaluate((a) => a.selectionStart <= 5), true, 'the arrow keys are for the code')
      await keys(page, 'Control+End', 'Control+Space')
      await list.waitFor()
      await quiet(page)
      await page.keyboard.type('o')
      assert.equal(await list.getByRole('option').first().textContent(), 'console')
      assert.equal(await keys(page, 'Enter'), 'JS code')
      assert.equal(await js.inputValue(), 'let a\nconsole')
      assert.deepEqual(await spoken(page), ['console inserted'])
      await keys(page, 'Enter')
      assert.equal(await js.inputValue(), 'let a\nconsole\n', 'else Enter is a new line')
      await write(page, 'HTML', 'words|', '')
      await keys(page, 'Control+Space')
      assert.equal(await lastSpoken(page), 'No suggestions here')
      await run(page, 'suggestions while')
      await write(page, 'JS', '|', 'con')
      await list.waitFor()
      await keys(page, 'Enter')
      assert.equal(await js.inputValue(), 'con\n', 'what opens by itself does not take Enter')
    })

    scenario('ask where the cursor is, and go to a line', async (page) => {
      const js = await write(page, 'JS', `${Array.from({ length: 300 }, (_, i) => `line${i + 1}()`).join('\n')}|`, '')
      await run(page, 'where am i')
      assert.equal(await lastSpoken(page), 'JS, line 300 of 300, column 10')
      assert.equal(await whereAmI(page), 'JS code')
      const go = async (query) => {
        await search(page, query)
        await page.keyboard.press('Enter')
        await closed(page)
        await settled(page)
        assert.equal(await whereAmI(page), 'JS code')
        return js.evaluate((a) => {
          const line = a.value.slice(0, a.selectionStart).split('\n').length
          const sheet = a.closest('.code-sheet').getBoundingClientRect()
          const y = a.getBoundingClientRect().top + (line - 0.5) * parseFloat(getComputedStyle(a).lineHeight)
          return [line, y > sheet.top + 30 && y < sheet.bottom]
        })
      }
      assert.deepEqual(await go(':12'), [12, true])
      assert.equal(await lastSpoken(page), 'Line 12: line12()')
      assert.deepEqual(await go('go to line 250'), [250, true])
      assert.deepEqual(await go(':9999'), [300, true], 'the last one')
      // From elsewhere, it is the editor that was used last.
      await press(page, 'Result')
      assert.deepEqual(await go(':7'), [7, true])
      await search(page, '>go to line')
      await page.keyboard.press('Enter')
      await dots(page).getByRole('status').getByText('Type a line number, up to 300').waitFor()
      await page.keyboard.type('3')
      await page.keyboard.press('Enter')
      await closed(page)
      assert.equal(await lastSpoken(page), 'Line 3: line3()')
    })

    scenario('read the help, and go on', async (page) => {
      await editor(page, 'CSS').focus()
      await run(page, 'help with keys')
      const help = page.getByRole('dialog', { name: 'Help with keys' })
      await help.getByText('Esc, then Tab').waitFor()
      assert.equal(await whereAmI(page), 'Close')
      assert.equal(await keys(page, 'Enter'), 'CSS code')
      await run(page, 'help with keys')
      assert.equal(await keys(page, 'Escape'), 'CSS code')
    })

    scenario('undo and redo, up to the last step', async (page) => {
      const css = await write(page, 'CSS', '|', 'p')
      await keys(page, 'Control+z')
      assert.equal(await lastSpoken(page), 'Undone in CSS: p removed')
      await keys(page, 'Control+z')
      assert.equal(await lastSpoken(page), 'Nothing to undo')
      assert.equal(await keys(page, 'Control+Shift+z', 'Control+Shift+z'), 'CSS code')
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

    scenario('duplicate, save and copy', async (page) => {
      await makeDot(page, 'Tree', '<p>1</p>')
      await leaveClipboard(page)
      assert.equal(await byLogo(page), 'Search dots, code and commands')
      await tabTo(page, 'Duplicate')
      assert.equal(await keys(page, 'Enter'), 'dotfivepen, dots')
      await said(page, 'Duplicated')
      assert.equal(await lastSpoken(page), 'Duplicated: this is now Tree (copy)')
      await tabTo(page, 'Copy link')
      await page.keyboard.press('Enter')
      await page.getByRole('heading', { name: 'Link copied' }).waitFor()
      const download = page.waitForEvent('download')
      assert.equal(await keys(page, 'Tab', 'Tab'), 'Save as HTML')
      assert.equal(await keys(page, 'Enter'), 'Copy link')
      await download
      await said(page, 'Saved as')
      assert.equal(await lastSpoken(page), 'Saved as Tree (copy).html')
      await page.keyboard.press('Enter')
      await page.getByRole('heading', { name: 'Link copied' }).waitFor()
      assert.equal(await keys(page, 'Tab', 'Tab', 'Tab'), 'Copy as Markdown')
      assert.equal(await keys(page, 'Enter'), 'Copy as Markdown')
      await page.getByRole('heading', { name: 'Copied as Markdown' }).waitFor()
      assert.equal(await lastSpoken(page), 'Copied as Markdown')
    })

    scenario('what follows on copying closes when Tab leaves it, and does not cover what comes next', async (page) => {
      await leaveClipboard(page)
      const copy = page.locator('.copy')
      await copy.focus()
      await page.keyboard.press('Enter')
      const more = page.getByRole('region', { name: 'Link copied' })
      await more.waitFor()
      assert.equal(await keys(page, 'Tab', 'Shift+Tab'), 'Copied', 'back to its button, it stays')
      await page.keyboard.press('Escape')
      await more.waitFor({ state: 'hidden' })
      await copy.focus()
      await page.keyboard.press('Enter')
      await more.waitFor()
      await keys(page, 'Tab')
      await page.getByLabel('Dot title').focus()
      await more.waitFor({ state: 'hidden' })
      assert.equal(await whereAmI(page), 'Dot title')
    })

    scenario('load a file', async (page) => {
      page.on('filechooser', () => {}) // Playwright takes a moment to start listening, so not just before the key.
      await byLogo(page)
      await tabTo(page, 'Open a file')
      const chooser = page.waitForEvent('filechooser')
      await page.keyboard.press('Enter')
      const file = (name, mimeType) => ({ name, mimeType, buffer: Buffer.from('<p>x</p>') })
      await (await chooser).setFiles(file('photo.png', 'image/png'))
      await page.getByText('Not loaded').waitFor()
      assert.equal(await lastSpoken(page), 'Not loaded: this is not an HTML file')
      assert.equal(await whereAmI(page), 'dotfivepen, dots')
      await byLogo(page)
      await tabTo(page, 'Open a file')
      const again = page.waitForEvent('filechooser')
      await page.keyboard.press('Enter')
      await (await again).setFiles(file('mine.html', 'text/html'))
      await reopened(page, 'mine')
      assert.equal(await page.title(), 'mine · dotfivepen', 'the title tells what has opened')
    })

    scenario('go back to an earlier dot', async (page) => {
      await twoDots(page)
      await byLogo(page)
      assert.equal(await keys(page, 'Escape'), 'dotfivepen, dots')
      await byLogo(page)
      assert.equal(await keys(page, 'Tab'), 'New dot')
      assert.match(await keys(page, 'Tab'), /^Second/)
      assert.equal(await keys(page, 'Tab'), 'Duplicate')
      assert.match(await keys(page, 'Tab'), /^First/)
      await page.keyboard.press('Enter')
      await reopened(page, 'First')
      assert.equal(await page.title(), 'First · dotfivepen')
    })

    scenario('switch the theme', async (page) => {
      await byLogo(page)
      await tabTo(page, 'Theme')
      await keys(page, 'ArrowDown', 'ArrowDown')
      assert.equal(await whereAmI(page), 'Theme')
      assert.equal(await page.evaluate(() => localStorage.theme), 'dark')
      assert.deepEqual(await spoken(page), [], 'the select says it itself')
    })

    scenario('show the result alone, and resize it', async (page) => {
      const button = page.getByRole('button', { name: 'Result', exact: true })
      await button.focus()
      assert.equal(await keys(page, 'Enter'), 'Result')
      assert.equal(await button.getAttribute('aria-pressed'), 'true')
      assert.deepEqual(await spoken(page), [], 'the button says it itself')
      assert.equal(await page.getByRole('separator').count(), 0)
      await page.getByRole('button', { name: 'CSS', exact: true }).focus()
      assert.equal(await keys(page, 'Enter'), 'CSS')
      const divider = page.getByRole('separator', { name: 'Resize code and result' })
      await divider.focus()
      assert.equal(await keys(page, 'ArrowRight'), 'Resize code and result')
      // Without limits of its own, a separator goes from 0 to 100, so that its value is the percentage.
      assert.deepEqual(await divider.evaluate((e) => [e.ariaValueNow, e.ariaValueMin, e.ariaValueMax]), ['45', null, null])
      await keys(page, 'Home')
      assert.equal(await divider.getAttribute('aria-valuenow'), '20')
    })

    scenario('enter the result, use it, and stay there when it reloads', async (page) => {
      await editor(page, 'HTML').fill('<button>one</button><button>two</button>')
      await result(page).getByText('two').waitFor() // Else a slow computer reloads the result once for each edit, the second time during this test.
      await editor(page, 'JS').fill('document.body.dataset.ran = Date.now()')
      await result(page).locator('[data-ran]').waitFor()
      await page.getByRole('separator').focus()
      assert.equal(await keys(page, 'Tab'), 'Inside Result')
      assert.equal(await result(page).getByText('one').evaluate((b) => b === document.activeElement), true)
      const ran = await result(page).locator('body').getAttribute('data-ran')
      await editor(page, 'JS').evaluate((a) => { a.value += ';'; a.dispatchEvent(new InputEvent('input')) })
      await result(page).locator(`[data-ran]:not([data-ran="${ran}"])`).waitFor()
      assert.equal(await whereAmI(page), 'Inside Result')
      // In pixels, because an iframe covers most outlines: the frame must show at the bottom edge too.
      const { x, y, width, height } = await page.getByRole('region', { name: 'Result', exact: true }).boundingBox()
      const edge = () => page.screenshot({ clip: { x: x + width / 2, y: y + height + 2, width: 20, height: 2 } }).then((png) => png.toString('base64'))
      const focused = await edge()
      await tabTo(page, 'Resize code and result', 'Shift+Tab')
      assert.notEqual(await edge(), focused, 'the focus shows all around')
      assert.equal(await page.locator('[data-focused]').count(), 0)
    })

    scenario('the dots give the focus back, wherever it was', async (page) => {
      await leaveClipboard(page)
      const back = async (from) => {
        await search(page)
        assert.equal(await whereAmI(page), 'Search dots, code and commands')
        assert.equal(await keys(page, 'Escape'), from)
      }
      await editor(page, 'CSS').focus()
      await back('CSS code')
      await page.locator('.copy').focus()
      await page.keyboard.press('Enter')
      await page.getByRole('heading', { name: 'Link copied' }).waitFor()
      await keys(page, 'Tab')
      await back('Copy link')
      // The way to its button for closing is short.
      await page.getByLabel('Dot title').focus()
      await search(page)
      assert.match(await keys(page, 'Shift+Tab'), /^Back to /)
      assert.equal(await keys(page, 'Enter'), 'Dot title')
    })

    scenario('commands take the code away and bring it back without losing the focus', async (page) => {
      const at = async (query) => (await run(page, query), whereAmI(page))
      await editor(page, 'CSS').focus()
      assert.equal(await at('go to result'), 'Inside Result')
      await page.getByRole('button', { name: 'JS', exact: true }).focus()
      assert.equal(await keys(page, 'Enter'), 'JS')
      assert.equal(await at('go to css'), 'CSS code')
      await page.getByRole('separator').focus()
      assert.equal(await at('enlarge code'), 'Resize code and result')
      assert.equal(await lastSpoken(page), 'code enlarged')
    })

    scenario('open a dot in a new tab from the search', async (page, context) => {
      await twoDots(page)
      await editor(page, 'HTML').focus()
      await search(page)
      const field = dots(page).getByRole('combobox', { name: 'Search dots' })
      assert.match(await field.evaluate((i) => document.getElementById(i.getAttribute('aria-describedby')).textContent), /^(Control|Command) Enter opens a dot in a new tab$/)
      await page.keyboard.type('first')
      const [other] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('Control+Enter')])
      await reopened(other, 'First')
      assert.equal(await whereAmI(page), 'HTML code')
    })

    scenario('open the result in a new tab', async (page, context) => {
      await editor(page, 'HTML').fill('<button>go</button>')
      await search(page, 'new tab')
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
      await quiet(page)
      await keys(page, 'Control+a', 'Tab', 'Shift+Tab')
      assert.deepEqual(await spoken(page), [], 'indenting is not announced')
    })

    scenario('undo tells what changed, but does not read out long code', async (page) => {
      await editor(page, 'JS').fill('one\ntwo\nthree')
      await editor(page, 'JS').fill('one\ntwo\nfour')
      const undo = () => page.keyboard.press('Control+z')
      await undo()
      assert.equal(await lastSpoken(page), 'Undone in JS: four removed, three added')
      await undo()
      assert.equal(await lastSpoken(page), 'Undone in JS: 3 lines removed')
      await editor(page, 'JS').fill('x'.repeat(100))
      await undo()
      assert.equal(await lastSpoken(page), 'Undone in JS: 100 characters removed')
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
      await page.waitForTimeout(1000)
      assert.ok(await shown.isVisible(), 'it stays in sight')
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
      await page.getByRole('heading', { name: 'Link copied' }).waitFor()
      assert.deepEqual(await spoken(page), ['Link copied. It is long: some apps may cut it off'])
    })

    scenario('how many results there are, in a pause', async (page) => {
      await makeDot(page, 'Fern', '<p>1</p>')
      await search(page, '>theme')
      await page.waitForFunction(() => window.spoken.length)
      assert.deepEqual(await spoken(page), ['3 results'])
      await page.keyboard.type(' dark')
      await page.waitForFunction(() => window.spoken.length > 1)
      assert.equal(await lastSpoken(page), '1 result')
      await page.keyboard.type('zz')
      await dots(page).getByRole('status').getByText('No dot or command matches').waitFor()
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
      const [tab] = await Promise.all([context.waitForEvent('page'), run(page, 'open result')])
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
      for (const open of [async () => {}, twoDots, openDots]) {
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

    scenario('suggestions, a line and Tab, by the name of a command', async (page) => {
      const js = await write(page, 'JS', 'one\ntwo\ncon|', '')
      const command = async (words, name) => {
        await say(page, 'dotfivepen, dots')
        await dots(page).waitFor()
        await page.keyboard.type(words)
        await say(page, name, 'option')
        await closed(page)
        await settled(page)
      }
      await command('suggestions', 'Show suggestions Ctrl Space')
      await say(page, 'console', 'option')
      assert.equal(await js.inputValue(), 'one\ntwo\nconsole')
      await write(page, 'JS', 'one\ntwo\ncon|', '')
      await press(page, 'Result')
      await command('suggestions', 'Show suggestions Ctrl Space')
      await say(page, 'const', 'option')
      assert.equal(await js.inputValue(), 'one\ntwo\nconst', 'also from elsewhere')
      await command('go to line 2', 'Go to line 2 in JS')
      assert.equal(await js.evaluate((a) => a.selectionStart), 4)
      await command('tab key', 'Tab key moves the focus Ctrl M')
      assert.equal(await keys(page, 'Tab'), 'Resize code and result')
    })

    scenario('a press on a suggestion can be taken back', async (page) => {
      const css = await write(page, 'CSS', 'p {\n  |\n}', 'backg')
      await page.getByRole('option', { name: 'background-color' }).hover()
      await page.mouse.down()
      await page.mouse.move(900, 600)
      await page.mouse.up()
      assert.equal(await css.inputValue(), 'p {\n  backg\n}')
    })

    scenario('the code and the result resize without dragging', async (page) => {
      const width = () => page.getByRole('region', { name: 'Result', exact: true }).evaluate((e) => e.offsetWidth)
      for (const [name, sign] of [['result', 1], ['code', -1]]) {
        const before = await width()
        await say(page, 'dotfivepen, dots')
        await dots(page).waitFor()
        await page.keyboard.type('enlarge') // Dictated.
        await say(page, `Enlarge ${name}`, 'option')
        await closed(page)
        assert.ok(sign * (await width() - before) > before * 0.1, name)
        assert.equal(await lastSpoken(page), `${name} enlarged`)
      }
      // Not offered when it could not do anything.
      await press(page, 'Result')
      await search(page, '>enlarge')
      assert.equal(await dots(page).getByRole('option').count(), 0)
    })

    scenario('the result resizes without dragging when it is above the code, too', async (page) => {
      const height = () => page.getByRole('region', { name: 'Result', exact: true }).evaluate((e) => e.offsetHeight)
      const before = await height()
      await run(page, 'enlarge result')
      assert.ok(await height() > before * 1.1)
    }, { viewport: { width: 700, height: 1000 } })

    scenario('the dots and what follows on copying', async (page) => {
      await makeDot(page, 'Tree', '<p>1</p>')
      await leaveClipboard(page)
      await say(page, 'dotfivepen, dots')
      await dots(page).waitFor()
      await say(page, 'Duplicate')
      await said(page, 'Duplicated')
      await say(page, 'dotfivepen, dots')
      await dots(page).waitFor()
      await say(page, 'Back to Tree (copy)')
      await closed(page)
      await say(page, 'Copy link')
      await page.getByRole('heading', { name: 'Link copied' }).waitFor()
      await say(page, 'Copy as Markdown')
      await page.getByRole('heading', { name: 'Copied as Markdown' }).waitFor()
      await say(page, 'dotfivepen, dots')
      await dots(page).waitFor()
      await page.keyboard.type('dark') // Dictated.
      await say(page, 'Dark theme', 'option')
      await said(page, 'Theme: dark')
    })
  })

  describe('zoomed in', () => {
    for (const height of [256, 300, 420, 500, 560, 700]) scenario(`the search fits a window ${height}px high`, async (page) => {
      await search(page, '>')
      await settled(page)
      assert.ok(await isWithin(page, dots(page)))
      await page.keyboard.press('ArrowUp')
      assert.ok(await isWithin(page, dots(page).locator('[aria-selected=true]')), 'the last command')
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
      const cut = () => page.evaluate(() => [...document.querySelectorAll('button, h2, .status, .end > *')].filter((e) => e.checkVisibility() && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)).map((e) => e.outerHTML.slice(0, 80)))
      assert.deepEqual(await cut(), [])
      await openDots(page)
      // What makes it easier to touch reaches beyond it, on purpose.
      await page.addStyleTag({ content: '.duplicate::after { display: none }' })
      assert.deepEqual(await cut(), [])
    }, { viewport: { width: 640, height: 512 } })
  })

  describe('in high contrast', () => {
    scenario('dividers, disabled buttons and selections can be told apart', async (page) => {
      const style = (locator, name) => locator.evaluate((e, name) => getComputedStyle(e)[name], name)
      const [ground] = [await style(page.locator('body'), 'backgroundColor')]
      assert.deepEqual(await page.getByRole('separator').evaluate((e, ground) => [getComputedStyle(e, '::after').opacity, getComputedStyle(e, '::after').backgroundColor !== ground], ground), ['1', true])
      await editor(page, 'HTML').focus()
      await keyboard(page, 200)
      const [undo, colon] = ['Undo', 'Colon'].map((name) => page.getByRole('button', { name, exact: true }))
      assert.notEqual(await style(undo, 'color'), await style(colon, 'color'), 'looks disabled')
      await keyboard(page, 0)
      await write(page, 'CSS', 'p {\n  |\n}', 'backg')
      await page.getByRole('listbox').waitFor()
      const [on, off] = [page.locator('.code-suggestions [aria-selected=true]'), page.locator('.code-suggestions [aria-selected=false]').first()]
      assert.notEqual(await style(on, 'outlineStyle'), await style(off, 'outlineStyle'))
      await search(page, '>')
      assert.notEqual(await style(dots(page).locator('[aria-selected=true]'), 'outlineStyle'), await style(dots(page).locator('[aria-selected=false]').first(), 'outlineStyle'))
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
