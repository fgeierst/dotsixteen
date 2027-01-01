// Whether people can use the app who do not see it, do not use a mouse, speak to it, zoom in, or need high contrast.
// What a screen reader makes of it is not tested: only what it gets, which is the accessible names and ariaNotify.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe } from 'node:test'
import { accessible, catchCopies, closed, createScenarios, dots, editor, endOfText, keyboard, leaveClipboard, makeDot, newDot, openDots, press, tapDivider, reopened, result, run, said, saved, search, settled, spoken, tile, time, write } from './harness.mjs'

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
      // The knob of a value lies over its editor, beside the value.
      const isKnob = el.matches('.code textarea') && hit?.closest('.patch')
      if (!el.contains(hit) && !hit?.contains(el) && !isKnob) problems.push(`covered by ${hit?.outerHTML.slice(0, 80)}`)
    }
    const outlined = [[el], [el.closest('.screen')], [el.matches('[role=slider], [role=separator]') && el, '::before'], [el.closest('.preview'), '::after']].some(([e, part]) => {
      const { outlineStyle, outlineWidth } = e ? getComputedStyle(e, part) : {}
      return outlineStyle && outlineStyle !== 'none' && parseFloat(outlineWidth) >= 1
    })
    // An editor has no frame, but its text cursor.
    const cursor = el.matches('.code textarea, #dots input') && getComputedStyle(el).caretColor
    const marked = outlined || (cursor && !/^rgba\(.*, 0\)$/.test(cursor))
    if (!marked) problems.push('no focus indicator')
    return { name, problems }
  })
  // In the result, what has the focus shows it itself, and there is no ring around all.
  if (name?.startsWith('Inside ') && problems.includes('no focus indicator') && await result(page).locator(':focus').evaluate((e) => getComputedStyle(e).outlineStyle !== 'none')) problems.splice(problems.indexOf('no focus indicator'), 1)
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
    if (/^(HTML|CSS|JS|README\.md) code$/.test(at)) await page.keyboard.press('Escape')
  }
  assert.fail(`${name} is not reachable, only ${passed.join(', ')}`)
}

/** Opens the dots with the logo. */
const byLogo = async (page) => {
  await page.getByRole('button', { name: 'dotsixteen, dots' }).focus()
  await page.keyboard.press('Enter')
  await dots(page).waitFor()
  return whereAmI(page)
}
/** Errors in the code are said when they come, and most code here is only words. */
const withoutErrors = async (page) => (await spoken(page)).filter((s) => !/^JS line|^No more errors/.test(s))
const lastSpoken = async (page) => (await withoutErrors(page)).at(-1)
const quiet = (page) => page.evaluate(() => { window.spoken.length = window.urgent.length = 0 })
/** The knobs and the replay load after a second. */
const ready = (page) => page.waitForFunction(() => document.querySelector('.play').ariaDisabled === 'false')
const isWithin = (page, locator) => locator.evaluate((e) => {
  const { left, top, right, bottom } = e.getBoundingClientRect()
  return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight
})
/** Two recent dots, and the second is open. */
const twoDots = async (page) => {
  await makeDot(page, 'First', '<p>1</p>')
  await page.evaluate(() => document.activeElement.blur()) // On a phone, an editor's keys take the place of the logo once they have loaded.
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
    await editor(page, 'README.md').fill('# a\n- `b` [c](d)\n> e')
  },
  'the way out of an editor': async (page) => { await editor(page, 'JS').press('Escape') },
  'a skip link': async (page) => { await page.keyboard.press('Tab') },
  'the focus in the result': async (page) => { await page.locator('iframe:not([inert])').focus() },
  'suggestions': async (page) => {
    await write(page, 'CSS', 'p {\n  |\n}', 'backg')
    await page.getByRole('listbox').waitFor()
  },
  'what follows on copying the link': async (page) => {
    await leaveClipboard(page)
    await press(page, 'Copy link')
    await page.getByRole('dialog', { name: 'Link copied' }).waitFor()
  },
  'the keyboard shortcuts': async (page) => {
    await run(page, 'keyboard shortcuts')
    await page.getByRole('dialog', { name: 'Keyboard shortcuts' }).waitFor()
  },
  'the keyboard shortcuts, off': async (page) => {
    await run(page, 'keyboard shortcuts')
    await page.getByRole('switch', { name: 'Custom shortcuts' }).uncheck()
  },
  'logging in': async (page) => {
    await run(page, 'log in')
    await page.getByLabel('Your handle').waitFor()
  },
  'no dots yet': openDots,
  'the dots': async (page) => {
    await twoDots(page)
    await openDots(page)
    // Pictures are drawn when they come into view.
    for (const title of ['First', 'Second']) {
      await tile(page, title).scrollIntoViewIfNeeded()
      await tile(page, title).locator('iframe').waitFor()
    }
  },
  'a deleted dot': async (page) => {
    await twoDots(page)
    await openDots(page)
    await dots(page).getByRole('button', { name: 'Delete First' }).click()
  },
  'the end of the dots': async (page) => { await openDots(page); await page.getByLabel('Theme').focus() },
  'the search, with commands': (page) => search(page, '>'),
  'the search, with code found': async (page) => {
    await twoDots(page)
    await search(page, 'special')
    await dots(page).locator('.snippet').waitFor()
  },
  'the search, with nothing found': (page) => search(page, 'zzz'),
  'the result alone': (page) => tapDivider(page),
  'a dot from a link': async (page) => {
    await makeDot(page, 'Shared', '<p>1</p>')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await page.getByText('From a link').waitFor()
  },
  'the result alone of a dot from a link': async (page) => {
    await VIEWS['a dot from a link'](page)
    await tapDivider(page)
  },
  'the help for an on-screen keyboard': async (page) => {
    await editor(page, 'CSS').focus()
    await keyboard(page, 125)
  },
  'a replay': async (page) => {
    await editor(page, 'HTML').fill('<p>1</p>')
    await editor(page, 'CSS').fill('p { color: red }')
    await ready(page)
    await run(page, 'replay')
    await page.locator('.play[data-on]').click()
    await page.getByRole('button', { name: 'Resume' }).waitFor()
  },
  'a problem': async (page) => {
    await editor(page, 'JS').fill('while (true) {}')
    await page.getByText('Stopped a loop').waitFor()
  },
  'all of an error': async (page) => {
    await editor(page, 'JS').fill('new Range().setStart(1)')
    await page.locator('h2 .error').click()
    await page.locator('.error-text').waitFor()
  },
}

/** Only CSS sees these, so a page that is switched to one looks the same as a page that was opened in it. */
const COLORS = {
  light: { colorScheme: 'light' },
  dark: { colorScheme: 'dark' },
  'high contrast, dark': { forcedColors: 'active', colorScheme: 'dark' },
  'high contrast, light': { forcedColors: 'active', colorScheme: 'light' },
  'more contrast': { contrast: 'more' },
}
/** The layout also depends on the size at the start. */
const SIZES = {
  // What a window of 1280 by 1024 has left.
  'zoomed to 200%': { viewport: { width: 640, height: 512 } },
  'zoomed to 400%': { viewport: { width: 320, height: 256 } },
  // The same as a phone of 360 by 640 with its text at 200%.
  'a phone at 200%': { viewport: { width: 180, height: 320 }, hasTouch: true, isMobile: true },
}
const MODES = { ...COLORS, ...SIZES }

describe('accessibility', { concurrency: 4 }, () => {
  const { scenario } = createScenarios()

  const show = async (page, view) => {
    await VIEWS[view](page)
    await page.locator('.keys').waitFor({ state: 'attached' }) // What loads after a second is checked too.
  }
  const fits = async (page) => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling')
    const dialog = page.locator('dialog[open]')
    if (await dialog.count()) assert.ok(await isWithin(page, dialog), 'the dialog fits')
  }
  for (const view of Object.keys(VIEWS)) {
    // One page for all colors: opening it takes longer than the checks.
    scenario(`${view} (${Object.keys(COLORS).join('; ')})`, async (page) => {
      await show(page, view)
      const failed = []
      for (const [mode, media] of Object.entries(COLORS)) try {
        await page.emulateMedia({ colorScheme: 'light', forcedColors: 'none', contrast: 'no-preference', ...media })
        await accessible(page, mode)
        await fits(page)
      } catch (error) {
        failed.push(`${mode}: ${error.message}`)
      }
      assert.equal(failed.join('\n\n'), '')
    }, { checked: true })

    for (const [mode, options] of Object.entries(SIZES)) scenario(`${view} (${mode})`, async (page) => {
      await show(page, view)
      await settled(page)
      await fits(page)
    }, options)
  }

  describe('by keyboard', () => {
    const SKIP = ['Skip to editor', 'Skip to result']
    const BAR = ['dotsixteen, dots', 'Time', 'Replay', 'Dot title', 'Copy link']
    const CODE = ['HTML code', 'CSS code', 'JS code', 'README.md code']
    // All comes where it is seen: from left to right, or in a tall window from top to bottom.
    const WIDE = [...SKIP, ...BAR, ...CODE, 'Resize code and result', 'Inside Result']
    const TALL = [...SKIP, 'Inside Result', 'Resize code and result', ...CODE, ...BAR]

    for (const [mode, STOPS, options] of [
      ['at normal size', WIDE, {}],
      ['in high contrast', WIDE, MODES['high contrast, dark']],
      ['in a tall window', TALL, { viewport: { width: 420, height: 800 } }],
      // Too narrow for the replay key. The search has it.
      ['zoomed to 400%', TALL.filter((name) => name !== 'Replay'), MODES['zoomed to 400%']],
    ]) scenario(`Tab goes through everything and back, ${mode}`, async (page) => {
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

    scenario('the bar changes its place with the shape of the window, and keeps the focus', async (page) => {
      const title = page.getByLabel('Dot title')
      const isFirst = () => page.evaluate(() => Boolean(document.querySelector('header').compareDocumentPosition(document.querySelector('main')) & Node.DOCUMENT_POSITION_FOLLOWING))
      await title.focus()
      assert.equal(await isFirst(), true)
      for (const [width, height, wide] of [[420, 800, false], [1280, 720, true]]) {
        await page.setViewportSize({ width, height })
        await page.waitForFunction((wide) => document.querySelector('#app').hasAttribute('data-wide') === wide, wide)
        assert.equal(await isFirst(), wide)
        assert.equal(await whereAmI(page), 'Dot title')
      }
    })

    scenario('write a dot, name it and copy its link', async (page) => {
      await catchCopies(page)
      assert.equal(await whereAmI(page), 'HTML code', 'ready to type')
      await page.keyboard.type('<b>hello')
      await page.keyboard.press('Escape')
      await tabTo(page, 'Dot title', 'Shift+Tab')
      await page.keyboard.press('ControlOrMeta+a')
      await page.keyboard.type('By hand')
      await tabTo(page, 'Copy link')
      await page.keyboard.press('Enter')
      await page.getByText('Link copied!').waitFor()
      assert.equal(await whereAmI(page), 'Close')
      assert.equal(await lastSpoken(page), 'Link copied!')
      const link = await page.evaluate(() => window.copied)
      await page.goto('about:blank')
      await page.goto(link)
      await reopened(page, 'By hand')
      await result(page).getByText('hello').waitFor()
    })

    scenario('an editor says how to leave it, and shows it while it has the focus', async (page) => {
      const tip = page.locator('#js .tip')
      const ring = () => editor(page, 'JS').evaluate((e) => getComputedStyle(e.closest('section'), '::after').outlineStyle)
      await page.locator('.readout').waitFor({ state: 'attached' }) // The ring comes with knob.css.
      assert.equal(await tip.isVisible(), false)
      await editor(page, 'JS').focus()
      assert.ok(await tip.isVisible())
      assert.deepEqual(await page.locator('.tip:visible').allTextContents(), ['Press Escape, then Tab to leave the editor'], 'only there')
      assert.match(await editor(page, 'JS').evaluate((e) => e.ariaDescribedByElements.map((hint) => hint.textContent).join(' ')), /^Press Escape, then Tab to leave the editor/)
      // Someone who only wanted to pass by.
      await keys(page, 'Shift+Tab')
      assert.equal(await lastSpoken(page), 'Press Escape, then Tab to leave the editor')
      await quiet(page)
      await keys(page, 'Tab', 'Tab')
      assert.deepEqual(await spoken(page), ['Press Escape, then Tab to leave the editor'], 'once is enough')
      assert.ok(await tip.isVisible())
      assert.equal(await tip.textContent(), 'Press Escape, then Tab to leave the editor')
      await keys(page, 'Escape')
      assert.equal(await tip.textContent(), '')
      assert.equal(await ring(), 'solid')
      assert.equal(await lastSpoken(page), 'Tab now leaves the editor')
      await page.keyboard.type('1') // No error: its key would be one more stop.
      assert.equal(await tip.textContent(), 'Press Escape, then Tab to leave the editor')
      assert.equal(await ring(), 'none')
      assert.equal(await keys(page, 'Tab'), 'JS code', 'no longer')
      assert.equal(await keys(page, 'Escape', 'Tab'), 'README.md code')
      assert.equal(await tip.isVisible(), false)
      assert.equal(await ring(), 'none')
      // On the way through, Tab goes on without Escape, and the ring shows it.
      assert.equal(await keys(page, 'Shift+Tab'), 'JS code')
      assert.equal(await ring(), 'solid')
      assert.equal(await tip.textContent(), '')
      assert.equal(await keys(page, 'Shift+Tab', 'Shift+Tab'), 'HTML code')
    })

    scenario('the ring of an editor lies right around its field, where screen magnifiers draw their frame', async (page) => {
      await page.locator('.readout').waitFor({ state: 'attached' }) // The ring comes with knob.css.
      for (const text of ['', 'a {\n  color: red;\n}\n'.repeat(3)]) {
        await editor(page, 'CSS').fill(text)
        await keys(page, 'Escape')
        const gaps = await editor(page, 'CSS').evaluate((area) => {
          const section = area.closest('section')
          const [field, around, style] = [area.getBoundingClientRect(), section.getBoundingClientRect(), getComputedStyle(section, '::after')]
          const px = (side) => parseFloat(style[side])
          return [field.top - around.top - section.clientTop - px('top'), field.left - around.left - px('left'), around.right - field.right - px('right'), around.bottom - field.bottom - px('bottom')].map(Math.round)
        })
        assert.deepEqual(gaps, [0, 0, 0, 0])
      }
    })

    scenario('the result has the language that the dot gives itself', async (page) => {
      const speaks = (lang) => result(page).locator(`html[lang="${lang}"] p`).waitFor()
      await editor(page, 'HTML').fill('<!-- <html lang="fr"> --><html title="a>b" lang="de"><p>Tee')
      await speaks('de')
      await editor(page, 'HTML').fill('<html lang=fr><p>Tee')
      await speaks('fr')
      await editor(page, 'HTML').fill('<html data-lang="de"><p>Tee')
      await speaks('en')
    })

    scenario('the caret shows and announces how to turn a value or open its options', async (page) => {
      const css = editor(page, 'CSS')
      await css.fill('p { display: flex; gap: 16px; opacity: 80%; color: pink }')
      await page.locator('#css .option').waitFor()
      assert.match(await css.evaluate((e) => e.ariaDescribedByElements.map((hint) => hint.textContent).join(' ')), /^Press Escape, then Tab to leave the editor On a number or color, press Alt.*On a value with options/)
      const tip = page.locator('#css .tip')
      const shows = (hint) => page.locator(`#css .tip[data-value-tip*='${hint}']`).waitFor()
      const to = (text, offset = 0) => css.evaluate((area, [text, offset]) => {
        const at = area.value.indexOf(text) + offset
        area.setSelectionRange(at, at)
      }, [text, offset])

      await quiet(page)
      await to('16px', -1)
      await page.keyboard.press('ArrowRight')
      await shows('turns')
      assert.equal(await tip.getAttribute('data-value-tip'), 'Alt ↑↓ turns, Shift ×10')
      const shown = () => tip.evaluate((e) => [getComputedStyle(e, '::before').fontSize, getComputedStyle(e).fontSize, e.offsetHeight])
      assert.deepEqual(await shown(), ['12px', '0px', 16], 'in place of the way out')
      assert.equal(await lastSpoken(page), 'Alt with Up or Down Arrow turns this value. Add Shift for ten steps.')
      await quiet(page)
      await page.keyboard.press('ArrowRight')
      await settled(page)
      assert.deepEqual(await spoken(page), [], 'staying in the same value is quiet')
      await page.keyboard.press('Alt+Shift+ArrowUp')
      assert.match(await css.inputValue(), /gap: 26px/)

      await to('80%', 2)
      await shows('turns')
      await to('pink', 1)
      await shows('turns')
      await to('flex', 1)
      await shows('opens')
      assert.equal(await tip.getAttribute('data-value-tip'), 'Alt ↑↓ opens options')
      assert.equal(await lastSpoken(page), 'Alt with Up or Down Arrow opens the options for this value.')
      await page.keyboard.press('Shift+ArrowRight')
      await page.locator('#css .tip:not([data-value-tip])').waitFor({ state: 'attached' })
      assert.equal(await tip.getAttribute('data-value-tip'), null)
      assert.equal((await shown())[1], '12px', 'the way out is back')
      assert.match(await tip.textContent(), /Escape, then Tab/)
      await to('26px', 1)
      await shows('turns')
      await editor(page, 'JS').focus()
      assert.equal(await tip.getAttribute('data-value-tip'), null)
    })

    scenario('what can be clicked stands out, also in high contrast', async (page) => {
      const css = await write(page, 'CSS', '|', 'p { width: 640px; display: grid }')
      await page.locator('#css .option').waitFor()
      // Against --bg, as in WCAG.
      const contrast = (knob = false) => page.evaluate((knob) => {
        const channels = (color) => {
          const context = document.createElement('canvas').getContext('2d')
          context.fillStyle = color
          context.fillRect(0, 0, 1, 1)
          return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3)
        }
        const light = (color) => channels(color).map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0)
        const ground = light(getComputedStyle(document.querySelector('.sheet')).backgroundColor)
        const shadow = (s) => light(/^rgba?\([^)]*\)/.exec(getComputedStyle(document.querySelector(s)).boxShadow)[0])
        const lamp = (field) => light(getComputedStyle(document.querySelector(`#${field}`)).getPropertyValue(`--${field}-lamp`))
        const isDark = matchMedia('(prefers-color-scheme: dark)').matches
        return (knob ? [isDark ? lamp('css') : shadow('.patch .knob')] : ['#css .number', '#css .option'].map(shadow))
          .map((line) => (Math.max(line, ground) + 0.05) / (Math.min(line, ground) + 0.05))
      }, knob)
      for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme })
        for (const ratio of await contrast()) assert.ok(ratio >= 3, `${ratio} in ${colorScheme}`)
      }
      await page.emulateMedia({ forcedColors: 'active' })
      const [ground, icon] = await page.locator('.copy').evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e.querySelector('path')).stroke])
      assert.notEqual(icon, ground)
      assert.equal(await page.locator('#css .number').evaluate((e) => getComputedStyle(e).visibility), 'visible')
      await page.emulateMedia({ forcedColors: 'none' })
      // The number beyond 100, for which a slider needs a range.
      await css.evaluate((a) => (a.focus(), a.setSelectionRange(a.value.indexOf('40px'), a.value.indexOf('40px'))))
      await page.keyboard.press('Alt+ArrowUp')
      const knob = page.getByRole('slider', { name: 'width, on the knob' })
      assert.deepEqual(await knob.evaluate((e) => [e.ariaValueNow, e.ariaValueMin, e.ariaValueMax, e.ariaValueText]), ['641', '0', '641', '641px'])
      // In light, its edge at the bottom. In dark, all of it.
      for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme })
        const [ratio] = await contrast(true)
        assert.ok(ratio >= 4.5, `knob: ${ratio} in ${colorScheme}`)
      }
    })

    scenario('turn off the shortcuts, which leaves the keys to others, and on again', async (page) => {
      const css = await write(page, 'CSS', 'p { top: 1|px }', '')
      await ready(page)
      const tip = page.locator('#css [data-value-tip]')
      await tip.waitFor()
      const described = await css.getAttribute('aria-describedby')
      await keys(page, 'ControlOrMeta+k')
      await page.keyboard.type('shortcuts')
      assert.equal(await keys(page, 'Enter'), 'Close')
      assert.equal(await keys(page, 'Tab'), 'Custom shortcuts')
      await keys(page, 'Space')
      const box = page.getByRole('switch', { name: 'Custom shortcuts' })
      assert.equal(await box.isChecked(), false)
      assert.equal(await keys(page, 'Escape'), 'CSS code', 'the focus is back')
      const before = await css.inputValue()
      // Not taken from whoever wants them, such as a screen reader or the browser.
      const taken = (key, more) => css.evaluate((el, [key, more]) => !el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more })), [key, more])
      const mac = await page.evaluate(() => /Mac/.test(navigator.platform))
      const mod = { ctrlKey: !mac, metaKey: mac }
      const custom = [['k', mod], ['u', mod], ['s', mod], ['/', mod], ['#', mod], [' ', { ctrlKey: true }], ['ArrowUp', { altKey: true }], ['ArrowDown', { altKey: true, shiftKey: true }]]
      for (const [key, more] of [...custom, ['x', mod]]) assert.equal(await taken(key, more), false, `${key} is free`)
      assert.equal(await css.inputValue(), before)
      assert.equal(await css.evaluate((el) => el.selectionStart === el.selectionEnd), true, 'no line is selected to be cut')
      assert.equal(await dots(page).isVisible(), false)
      assert.equal(await tip.count(), 0, 'no hint at a key that does nothing')
      assert.equal(await css.getAttribute('aria-describedby'), 'hint')
      assert.equal(await page.getByRole('button', { name: 'dotsixteen, dots' }).getAttribute('title'), 'Dots and search')
      // These stay.
      await page.keyboard.type('x')
      await keys(page, 'ControlOrMeta+z')
      assert.equal(await css.inputValue(), before)
      // It is remembered, and the way back needs no shortcut.
      await saved(page)
      await page.reload()
      await ready(page)
      await editor(page, 'CSS').focus()
      await page.keyboard.press('ControlOrMeta+k')
      assert.equal(await dots(page).isVisible(), false)
      await byLogo(page)
      await page.keyboard.type('>keyboard shortcuts')
      await page.getByRole('option', { name: 'Keyboard shortcuts' }).waitFor()
      await keys(page, 'Enter', 'Tab', 'Space', 'Escape')
      await editor(page, 'CSS').evaluate((a) => (a.focus(), a.setSelectionRange(a.value.indexOf('px'), a.value.indexOf('px'))))
      await tip.waitFor()
      assert.equal(await editor(page, 'CSS').getAttribute('aria-describedby'), described)
      for (const [key, more] of custom.slice(3)) assert.equal(await taken(key, more), true, `${key} is ours`)
    })

    scenario('undo and redo, up to the last step', async (page) => {
      const css = await write(page, 'CSS', '|', 'p')
      await keys(page, 'ControlOrMeta+z')
      assert.equal(await lastSpoken(page), 'Undone in CSS: p removed')
      await keys(page, 'ControlOrMeta+z')
      assert.equal(await lastSpoken(page), 'Nothing to undo')
      assert.equal(await keys(page, 'ControlOrMeta+Shift+z', 'ControlOrMeta+Shift+z'), 'CSS code')
      assert.equal(await css.inputValue(), 'p')
      assert.equal(await lastSpoken(page), 'Nothing to redo')
    })

    scenario('replay, pause and stop, and only the start and the end are said', async (page) => {
      await write(page, 'CSS', '|', 'one two three four five')
      await ready(page)
      await page.keyboard.press('Escape')
      await tabTo(page, 'Replay', 'Shift+Tab')
      await quiet(page)
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => /one t/.test(document.querySelector('#css textarea').value) && document.querySelector('#css textarea').value.length < 12)
      assert.equal(await whereAmI(page), 'Pause')
      await page.keyboard.press('Enter')
      assert.equal(await whereAmI(page), 'Resume')
      const [start, paused, ...more] = await spoken(page)
      assert.equal(start, 'Replaying 5 steps')
      assert.match(paused, /^Paused at step [1-3] of 5$/)
      assert.deepEqual(more, [])
      assert.match(await time(page).getAttribute('aria-valuetext'), /^[1-3] of 5 steps$/)
      await page.keyboard.press('Enter')
      await page.getByRole('button', { name: 'Replay' }).waitFor()
      assert.equal(await lastSpoken(page), 'Replay finished')
      assert.equal(await editor(page, 'CSS').inputValue(), 'one two three four five')
      await page.keyboard.press('Enter')
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Replay' }).waitFor()
      assert.equal(await lastSpoken(page), 'Replay ended')
      // Not checked while it fades.
      await page.waitForFunction(() => !document.querySelector('.readout').checkVisibility({ visibilityProperty: true }))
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
      // Enter takes it too. Without a list it starts a new line, also after Escape.
      await write(page, 'CSS', 'p {\n  |\n}', 'backg')
      await page.getByRole('listbox').waitFor()
      await page.keyboard.press('Enter')
      assert.equal(await css.inputValue(), 'p {\n  background: ;\n}')
      await page.keyboard.press('Enter')
      assert.equal(await css.inputValue(), 'p {\n  background: \n  ;\n}')
      for (const [first, rest] of [['Escape', 'Enter'], ['Shift+Enter']]) {
        await write(page, 'CSS', 'p {\n  |\n}', 'backg')
        await page.getByRole('listbox').waitFor()
        await page.keyboard.press(first)
        if (rest) await page.keyboard.press(rest)
        assert.match(await css.inputValue(), /^p \{\n  backg\n\s*\n\}$/, first)
      }
      await write(page, 'HTML', '|', 'ul>li*2')
      await keys(page, 'Tab')
      assert.equal(await lastSpoken(page), 'Expanded to 4 lines')
    })

    scenario('fork, save and copy', async (page) => {
      await makeDot(page, 'Tree', '<p>1</p>')
      await leaveClipboard(page)
      assert.equal(await byLogo(page), 'Search dots and commands')
      await tabTo(page, 'Fork')
      assert.equal(await keys(page, 'Enter'), 'dotsixteen, dots')
      await said(page, 'Forked')
      assert.equal(await lastSpoken(page), 'Forked: this is now Tree 2')
      await tabTo(page, 'Copy link')
      await page.keyboard.press('Enter')
      await page.getByRole('heading', { name: 'Link copied!' }).waitFor()
      const download = page.waitForEvent('download')
      await tabTo(page, 'Save as HTML')
      assert.equal(await keys(page, 'Enter'), 'Copy link')
      await download
      await said(page, 'Saved as')
      assert.equal(await lastSpoken(page), 'Saved as Tree 2.html')
      await page.keyboard.press('Enter')
      await page.getByRole('heading', { name: 'Link copied!' }).waitFor()
      await tabTo(page, 'Copy as Markdown')
      assert.equal(await keys(page, 'Enter'), 'Copy as Markdown')
      await page.getByRole('heading', { name: 'Copied as Markdown' }).waitFor()
      assert.equal(await lastSpoken(page), 'Copied as Markdown')
    })

    scenario('what follows on copying keeps the focus until it closes, and gives it back', async (page) => {
      await leaveClipboard(page)
      const copy = page.locator('.copy')
      const more = page.getByRole('dialog', { name: 'Link copied' })
      const open = async () => {
        await copy.focus()
        await page.keyboard.press('Enter')
        await more.waitFor()
        assert.equal(await whereAmI(page), 'Close')
      }
      await open()
      await page.getByLabel('Dot title').evaluate((e) => e.focus())
      assert.equal(await whereAmI(page), 'Close', 'the page behind cannot be used')
      assert.equal(await keys(page, 'Tab', 'Shift+Tab'), 'Close')
      assert.equal(await keys(page, 'Enter'), 'Copy link')
      await open()
      assert.equal(await keys(page, 'Escape'), 'Copy link')
      await open()
      await page.mouse.click(5, 400)
      await more.waitFor({ state: 'hidden' })
      // By mouse, so it is not marked.
      assert.ok(await copy.evaluate((b) => b === document.activeElement))
    })

    scenario('what follows on copying shows with the result alone too, where there is no button', async (page) => {
      await leaveClipboard(page)
      await tapDivider(page)
      await run(page, 'copy link')
      const more = page.getByRole('dialog', { name: 'Link copied' })
      await more.waitFor()
      await settled(page)
      assert.ok(await isWithin(page, more))
      await page.keyboard.press('Escape')
      await more.waitFor({ state: 'hidden' })
    })

    scenario('load a file', async (page) => {
      page.on('filechooser', () => {}) // Playwright takes a moment to start listening, so not just before the key.
      await byLogo(page)
      await page.keyboard.type('>open html')
      await page.getByRole('option', { name: 'Open HTML file…' }).waitFor()
      const chooser = page.waitForEvent('filechooser')
      await page.keyboard.press('Enter')
      const file = (name, mimeType) => ({ name, mimeType, buffer: Buffer.from('<p>x</p>') })
      await (await chooser).setFiles(file('photo.png', 'image/png'))
      await page.getByText('Not loaded').waitFor()
      assert.equal(await lastSpoken(page), 'Not loaded: this is not an HTML file')
      assert.equal(await whereAmI(page), 'dotsixteen, dots')
      await byLogo(page)
      await page.keyboard.type('>open html')
      await page.getByRole('option', { name: 'Open HTML file…' }).waitFor()
      const again = page.waitForEvent('filechooser')
      await page.keyboard.press('Enter')
      await (await again).setFiles(file('mine.html', 'text/html'))
      await reopened(page, 'mine')
      assert.equal(await page.title(), 'mine · dotsixteen', 'the title tells what has opened')
    })

    scenario('go back to an earlier dot', async (page) => {
      await twoDots(page)
      await byLogo(page)
      assert.equal(await keys(page, 'Escape'), 'dotsixteen, dots')
      await byLogo(page)
      assert.equal(await keys(page, 'Tab'), 'New dot')
      assert.match(await keys(page, 'Tab', 'Tab', 'Tab', 'Tab'), /^Second/)
      assert.equal(await keys(page, 'Tab'), 'Fork')
      assert.equal(await keys(page, 'Tab'), 'Delete Second')
      assert.match(await keys(page, 'Tab'), /^First/)
      await page.keyboard.press('Enter')
      await reopened(page, 'First')
      assert.equal(await page.title(), 'First · dotsixteen')
    })

    scenario('switch the theme', async (page) => {
      await byLogo(page)
      await tabTo(page, 'Theme')
      await keys(page, 'd')
      assert.equal(await whereAmI(page), 'Theme')
      assert.equal(await page.evaluate(() => localStorage.theme), 'dark')
      assert.deepEqual(await spoken(page), [], 'the select says it itself')
    })

    scenario('show the result alone, and resize it', async (page) => {
      const divider = page.getByRole('separator')
      const says = () => divider.evaluate((e) => [document.querySelector('main').dataset.view, e.ariaValueNow, e.ariaValueText])
      await divider.focus()
      assert.equal(await keys(page, 'Enter'), 'View source', 'the focus stays')
      assert.deepEqual(await says(), ['result', '0', 'Result alone'])
      assert.deepEqual(await spoken(page), [], 'the divider says it itself')
      await keys(page, 'ArrowLeft')
      assert.deepEqual(await says(), ['result', '0', 'Result alone'], 'it cannot go further')
      await keys(page, 'ArrowRight')
      assert.deepEqual(await says(), ['code', '40', null])
      await keys(page, 'Enter', 'Enter')
      assert.deepEqual(await says(), ['code', '40', null])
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
      // The reload has left the focus on the result itself. On a button, that has its own ring, and there is no other.
      await keys(page, 'Tab')
      await page.locator('[data-focused]').waitFor({ state: 'detached' })
      await result(page).locator('body').evaluate(() => document.activeElement.blur())
      await page.locator('[data-focused]').waitFor()
      // In pixels, because an iframe covers most outlines: the frame must show at the bottom edge too, on top of the dot.
      const { x, y, width, height } = await page.getByRole('region', { name: 'Result', exact: true }).boundingBox()
      const edge = () => page.screenshot({ clip: { x: x + width / 2, y: y + height - 2, width: 20, height: 2 } }).then((png) => png.toString('base64'))
      const focused = await edge()
      await tabTo(page, 'Resize code and result', 'Shift+Tab')
      assert.notEqual(await edge(), focused, 'the focus shows all around')
      assert.equal(await page.locator('[data-focused]').count(), 0)
    })

    scenario('the dots give the focus back, wherever it was', async (page) => {
      await leaveClipboard(page)
      const back = async (from) => {
        await search(page)
        assert.equal(await whereAmI(page), 'Search dots and commands')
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
      assert.equal(await keys(page, 'Shift+Tab'), 'Close dots')
      assert.equal(await keys(page, 'Enter'), 'Dot title')
    })

    scenario('commands take the code away and bring it back without losing the focus', async (page) => {
      const at = async (query) => (await run(page, query), whereAmI(page))
      await editor(page, 'CSS').focus()
      assert.equal(await at('hide source'), 'View source')
      assert.equal(await at('view source'), 'CSS code')
      for (let i = 0; i < 2; i++) {
        assert.equal(await keys(page, 'ControlOrMeta+u'), 'View source')
        assert.equal(await editor(page, 'CSS').count(), 0)
        assert.equal(await keys(page, 'ControlOrMeta+u'), 'CSS code', 'back where it was')
      }
      // Not behind the dots.
      await search(page)
      await page.keyboard.press('ControlOrMeta+u')
      await page.keyboard.press('Escape')
      await closed(page)
      assert.equal(await whereAmI(page), 'CSS code')
    })

    scenario('open a dot in a new tab from the search', async (page, context) => {
      await twoDots(page)
      await editor(page, 'HTML').focus()
      await search(page)
      const field = dots(page).getByRole('combobox', { name: 'Search dots' })
      assert.match(await field.evaluate((i) => document.getElementById(i.getAttribute('aria-describedby')).textContent), /^(Control|Command) Enter opens a dot in a new tab$/)
      await page.keyboard.type('first')
      const [other] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('ControlOrMeta+Enter')])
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
      // Without errors when it runs: those are announced too.
      await write(page, 'JS', '1;\n2;|', '')
      await keys(page, 'ControlOrMeta+/')
      assert.equal(await lastSpoken(page), 'Commented out')
      await keys(page, 'ControlOrMeta+/')
      assert.equal(await lastSpoken(page), 'Uncommented')
      await quiet(page)
      await keys(page, 'ControlOrMeta+a', 'Tab', 'Shift+Tab')
      assert.deepEqual(await withoutErrors(page), [], 'indenting is not announced')
    })

    scenario('commenting from the menu, and asking for suggestions where there are none', async (page) => {
      const js = await write(page, 'JS', '1;|', '')
      await run(page, 'comment lines')
      assert.equal(await js.inputValue(), '// 1;')
      assert.equal(await lastSpoken(page), 'Commented out')
      await page.waitForFunction(() => document.activeElement.hasAttribute('aria-autocomplete'))
      await keys(page, 'Control+Space')
      assert.equal(await lastSpoken(page), 'No suggestions here')
    })

    scenario('moving lines, but not away from a value', async (page) => {
      const css = await write(page, 'CSS', 'a {\n  top: 1px;\n  c|olor: red;\n}', '')
      await ready(page) // The knob, too.
      await page.waitForFunction(() => document.activeElement.hasAttribute('aria-autocomplete'))
      await keys(page, 'Alt+ArrowUp')
      assert.equal(await css.inputValue(), 'a {\n  color: red;\n  top: 1px;\n}')
      assert.equal(await lastSpoken(page), 'Moved to line 2')
      await keys(page, 'Alt+ArrowUp', 'Alt+ArrowUp')
      assert.equal(await lastSpoken(page), 'Already at the top')
      await css.evaluate((a) => a.setSelectionRange(a.value.indexOf('1px'), a.value.indexOf('1px')))
      await keys(page, 'Alt+ArrowUp')
      assert.equal(await css.inputValue(), '  color: red;\na {\n  top: 2px;\n}', 'the value wins')
      // With several lines selected there is no value to turn.
      await css.evaluate((a) => a.setSelectionRange(a.value.indexOf('2px'), a.value.length))
      await keys(page, 'Alt+ArrowUp')
      assert.equal(await css.inputValue(), '  color: red;\n  top: 2px;\n}\na {')
      assert.equal(await lastSpoken(page), 'Moved to lines 2 to 3')
    })

    scenario('undo tells what changed, but does not read out long code', async (page) => {
      await editor(page, 'JS').fill('one\ntwo\nthree')
      await editor(page, 'JS').fill('one\ntwo\nfour')
      const undo = () => page.keyboard.press('ControlOrMeta+z')
      await undo()
      assert.equal(await lastSpoken(page), 'Undone in JS: four removed, three added')
      await undo()
      assert.equal(await lastSpoken(page), 'Undone in JS: 3 lines removed')
      await editor(page, 'JS').fill('x'.repeat(100))
      await undo()
      assert.equal(await lastSpoken(page), 'Undone in JS: 100 characters removed')
    })

    scenario('a stopped loop: again when the script changes, not with every other edit', async (page) => {
      const loops = async () => (await spoken(page)).filter((m) => m === 'JS line 1: Stopped a loop that ran too long').length
      const shown = page.getByText('Stopped a loop')
      await editor(page, 'JS').fill('while (true) {}')
      await shown.waitFor()
      assert.equal(await loops(), 1)
      await editor(page, 'HTML').fill('<p>words</p>')
      await page.waitForTimeout(2500) // It has run again, for a second.
      assert.ok(await shown.isVisible())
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
      await page.getByRole('heading', { name: 'Link copied!' }).waitFor()
      assert.deepEqual(await spoken(page), ['Link copied! It is long: some apps may cut it off'])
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
      await page.keyboard.press('ControlOrMeta+a')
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

    scenario('a press on a suggestion can be taken back', async (page) => {
      const css = await write(page, 'CSS', 'p {\n  |\n}', 'backg')
      await page.getByRole('option', { name: 'background-color' }).hover()
      await page.mouse.down()
      await page.mouse.move(900, 600)
      await page.mouse.up()
      assert.equal(await css.inputValue(), 'p {\n  backg\n}')
    })

    scenario('the dots and what follows on copying', async (page) => {
      await makeDot(page, 'Tree', '<p>1</p>')
      await leaveClipboard(page)
      await say(page, 'dotsixteen, dots')
      await dots(page).waitFor()
      await say(page, 'Fork')
      await said(page, 'Forked')
      await closed(page)
      await say(page, 'dotsixteen, dots')
      await dots(page).waitFor()
      await say(page, 'Close dots')
      await closed(page)
      await say(page, 'Copy link')
      await page.getByRole('heading', { name: 'Link copied' }).waitFor()
      await say(page, 'Copy as Markdown')
      await page.getByRole('heading', { name: 'Copied as Markdown' }).waitFor()
      await say(page, 'dotsixteen, dots')
      await dots(page).waitFor()
      await page.keyboard.type('dark') // Dictated.
      await say(page, 'Dark theme', 'option')
      await said(page, 'Theme: dark')
    })
  })

  describe('zoomed in', () => {
    const PHONE = MODES['a phone at 200%']
    /** While an editor has the focus, the bar has other keys. */
    const away = (page) => page.evaluate(() => document.activeElement.blur()).then(() => page.locator('.logo').waitFor())
    const inside = async (page, ...locators) => {
      for (const locator of locators) assert.ok(await isWithin(page, locator), `${locator} is in sight`)
    }

    scenario('everything in the bar has room on a phone at 200%', async (page) => {
      // The page scrolls a little here.
      await page.getByRole('button', { name: 'Copy link' }).scrollIntoViewIfNeeded()
      await inside(page, page.locator('.logo'), time(page), page.getByLabel('Dot title'), page.getByRole('button', { name: 'Copy link' }))
      assert.ok(await page.getByLabel('Dot title').evaluate((e) => e.clientWidth) >= 60, 'the name can be read')
    }, PHONE)

    scenario('the text follows the size that is set in the phone', async (page, context) => {
      const cdp = await context.newCDPSession(page)
      const size = () => editor(page, 'HTML').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))
      assert.equal(await size(), 16)
      await cdp.send('Emulation.setEmulatedOSTextScale', { scale: 2 })
      await page.waitForFunction(() => matchMedia('(max-width: 19rem)').matches)
      assert.equal(await size(), 32)
      await fits(page)
    }, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    // Only Apple's browsers know the font that tells the setting, so this plays it.
    for (const [px, expected] of [[17, 16], [23, 21.6], [34, 32], [53, 32]]) scenario(`the text follows an iPhone whose own text has ${px}px`, async (page) => {
      await page.addInitScript((px) => {
        const [supports, style] = [CSS.supports.bind(CSS), window.getComputedStyle.bind(window)]
        CSS.supports = (...query) => /-apple-system-body|touch-callout/.test(query.join()) || supports(...query)
        window.getComputedStyle = (el, ...rest) => (el === document.documentElement && document.currentScript ? { fontSize: `${px}px` } : style(el, ...rest))
      }, px)
      await page.reload()
      const size = await editor(page, 'HTML').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))
      assert.ok(Math.abs(size - expected) < 0.1, `${size}px`)
      // The layout for little room comes too.
      const [logo, link] = await Promise.all(['.logo', '.copy'].map((s) => page.locator(s).evaluate((e) => e.getBoundingClientRect().top)))
      assert.equal(link > logo + 10, size === 32)
      await fits(page)
    }, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    scenario('names of dots and commands are not cut off on a phone at 200%', async (page) => {
      await makeDot(page, 'A name that is rather long', '<p>1</p>')
      await away(page)
      await openDots(page)
      const cut = () => dots(page).evaluate((d) => [...d.querySelectorAll('.hit, select, .login')].filter((e) => e.checkVisibility() && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth)).map((e) => e.outerHTML.slice(0, 80)))
      assert.deepEqual(await cut(), [])
      await page.getByRole('button', { name: 'Close dots' }).click()
      await closed(page)
      await search(page, '>')
      assert.deepEqual(await cut(), [])
    }, PHONE)

    scenario('the keyboard can be hidden, and the cursor is in sight, on a phone at 200%', async (page) => {
      await editor(page, 'CSS').fill('p {\n}\n'.repeat(20))
      await keyboard(page, 130)
      await page.keyboard.press(endOfText)
      await page.keyboard.type('a')
      await inside(page, page.getByRole('button', { name: 'Hide the keyboard' }))
      // The browser tells of the scrolling with the next frame, and then the lines are painted.
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
      // The last painted line, which has the cursor. Not under the heading, nor under the bar.
      const [line, heading, bar] = await page.evaluate(() => [[...document.querySelectorAll('#css .code-lines > div')].at(-1), document.querySelector('#css h2'), document.querySelector('.bar')].map((e) => e.getBoundingClientRect().toJSON()))
      assert.ok(line.top >= heading.bottom - 1 && line.bottom <= bar.top + 1, JSON.stringify({ line, heading, bar }))
    }, PHONE)

    scenario('the way to the code and the replay fit side by side or not at all, on a phone at 200%', async (page) => {
      await editor(page, 'HTML').fill('<p>1</p>')
      await away(page)
      await ready(page)
      await page.getByRole('separator').press('Enter')
      await settled(page)
      await inside(page, page.getByRole('separator'), page.getByRole('button', { name: 'Replay' }))
      await page.evaluate(() => document.querySelector('#app').setAttribute('data-foreign', ''))
      await inside(page, page.getByRole('separator'), page.getByRole('button', { name: 'Replay' }), page.locator('.logo'))
    }, PHONE)

    for (const height of [256, 300, 420, 500, 560, 700]) scenario(`the search fits a window ${height}px high`, async (page) => {
      await search(page, '>')
      await settled(page)
      assert.ok(await isWithin(page, dots(page)))
      await page.keyboard.press('ArrowUp')
      assert.ok(await isWithin(page, dots(page).locator('[aria-selected=true]')), 'the last command')
    }, { viewport: { width: 640, height } })

    for (const [where, before, height] of [['below', '', 450], ['above', 'a {}\n'.repeat(40), 450]]) scenario(`suggestions ${where} the word leave it in sight, and the first one near it`, async (page) => {
      await write(page, 'CSS', `${before}h1 {\n  |\n}`, '')
      await page.keyboard.press('ArrowRight') // The browser brings the caret into view.
      await page.keyboard.press('ArrowLeft')
      await page.waitForFunction(() => [...document.querySelectorAll('#css .code-lines > div')].some((line) => line.textContent === 'h1 {'))
      await page.keyboard.type('co')
      await page.getByRole('option').first().waitFor()
      const boxes = () => page.evaluate(() => {
        const box = (e) => e.getBoundingClientRect().toJSON()
        const list = document.querySelector('.code-suggestions:popover-open')
        return { list: box(list), first: box(list.firstElementChild), word: box(list.parentElement.querySelector('.word')), room: innerHeight }
      })
      // All that start with `co`, and then only a few.
      for (const more of ['', 'lor']) {
        await page.keyboard.type(more)
        await settled(page)
        const { list, first, word, room } = await boxes()
        assert.ok(list.top >= 0 && list.bottom <= room, 'in the window')
        if (where === 'below') assert.ok(Math.abs(list.top - word.bottom) < 2, JSON.stringify({ list, word }))
        else assert.ok(Math.abs(list.bottom - word.top) < 2 && word.top - first.top < 110, JSON.stringify({ list, first, word }))
      }
    }, { viewport: { width: 928, height } })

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
      await page.addStyleTag({ content: '.actions button::after { display: none }' })
      assert.deepEqual(await cut(), [])
    }, { viewport: { width: 640, height: 512 } })
  })

  describe('in high contrast', () => {
    scenario('dividers, keys and selections can be told apart', async (page) => {
      const style = (locator, name) => locator.evaluate((e, name) => getComputedStyle(e)[name], name)
      // The divider is a line of its own here, with the arrow on it.
      const strip = await style(page.getByRole('separator'), 'backgroundColor')
      assert.notEqual(strip, await style(page.locator('body'), 'backgroundColor'), 'the divider')
      assert.notEqual(await style(page.getByRole('separator').locator('path'), 'stroke'), strip, 'the arrow')
      // The colors come with knob.css.
      await page.locator('.readout').waitFor({ state: 'attached' })
      await tapDivider(page)
      assert.notEqual(await style(page.getByRole('separator'), 'color'), await style(page.getByRole('separator'), 'backgroundColor'), 'View source')
      await tapDivider(page)
      await editor(page, 'HTML').focus()
      await keyboard(page, 200)
      assert.notEqual(await style(page.getByRole('button', { name: 'Slash', exact: true }), 'borderStyle'), 'none', 'a key has an edge')
      await keyboard(page, 0)
      await write(page, 'CSS', 'p {\n  |\n}', 'backg')
      await page.getByRole('listbox').waitFor()
      const [on, off] = [page.locator('.code-suggestions [aria-selected=true]'), page.locator('.code-suggestions [aria-selected=false]').first()]
      assert.notEqual(await style(on, 'outlineStyle'), await style(off, 'outlineStyle'))
      await search(page, '>')
      assert.notEqual(await style(dots(page).locator('[aria-selected=true]'), 'backgroundColor'), await style(dots(page).locator('[aria-selected=false]').first(), 'backgroundColor'))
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
