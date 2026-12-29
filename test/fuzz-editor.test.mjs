// Random typing, pasting, moving, composing, commenting, completing and undoing in the three
// editors of a dot, which share one undo stack. Runs the real editor in Chromium, by itself.
//   Undo:   undoing everything restores the start exactly, redoing everything the end.
//   Model:  every undo leads to a text there was before; redo leads back to where undo came from.
//   Replay: whatever it shows, it ends at the very step it should, with all steps still there.
//   Edits:  typing, Enter and pasting leave everything outside the selection alone.
//           Commenting, indenting or moving lines, and back, changes nothing.
//   Paint:  what is shown equals what an editor shows that starts with this text.
import { after, before, test } from 'node:test'
import * as fc from 'fast-check'
import { chromium } from 'playwright'
import { bundle, check } from './fuzz.mjs'

const FIELDS = ['html', 'css', 'js']

let browser, page
before(async () => {
  const { js, css } = await bundle('Fuzz', `
    import '/packages/dot/src/editor/editor.css'
    export { createEditor } from '/packages/dot/src/editor/editor.ts'
    export { createAppHistory } from '/packages/dot/src/editor/app-history.ts'`)
  browser = await chromium.launch()
  page = await browser.newPage()
  await page.setContent('<div class="host"></div><div class="host"></div><div class="host"></div><div id="fresh"></div>')
  await page.addStyleTag({ content: `${css} .host { height: 200px; overflow: auto; position: relative }` })
  await page.addScriptTag({ content: js })
  await page.evaluate(`window.runCase = ${runCase}`)
})
after(() => browser?.close())

/** Runs in the page. Returns what went wrong, or how much was checked. */
async function runCase(FIELDS, start, actions) {
  let now = 1e12
  Date.now = () => now
  const { createEditor, createAppHistory } = window.Fuzz
  const hosts = [...document.querySelectorAll('.host')]
  const stats = { undos: 0, redos: 0, replays: 0, accepted: 0, toggled: 0, painted: 0 }
  let history, areas
  let texts = [...start]
  /** Every state so far, and those that redo leads back to. */
  let past = [JSON.stringify(texts)]
  let redoable = []

  const fail = (rule, detail) => { throw Object.assign(new Error(rule), { detail }) }
  const equal = (is, should, rule) => { if (is !== should) fail(rule, `is     ${JSON.stringify(is)}\nshould ${JSON.stringify(should)}`) }
  const state = () => JSON.stringify(areas.map((a) => a.value))

  /** Types come from a worker: a moment later, and not always. */
  const membersAt = async ({ js, offset }) => {
    if (offset % 5 === 0) throw new Error('did not load')
    return offset % 2 ? [] : [...new Set(js.match(/[a-z]\w*/g)), 'append', 'abs', 'log']
  }

  const mount = async () => {
    history = createAppHistory()
    areas = FIELDS.map((language, i) => {
      hosts[i].replaceChildren()
      return createEditor(hosts[i], { language, value: texts[i], label: language, onInput: (value) => (texts[i] = value), history, membersAt })
    })
    // Suggestions load on the first focus, but not in the first second of a page.
    for (const area of areas) {
      area.focus()
      area.setSelectionRange(area.value.length, area.value.length)
      for (let i = 0; i < 1000 && !area.hasAttribute('aria-autocomplete'); i++) await new Promise((done) => setTimeout(done))
      if (!area.hasAttribute('aria-autocomplete')) fail('suggestions must load')
    }
  }
  await mount()

  /** Never into the middle of an emoji: no browser puts a caret there. */
  const snap = (text, at) => (/^[\uD800-\uDBFF][\uDC00-\uDFFF]/.test(text.slice(at - 1, at + 1)) ? at - 1 : at)
  const press = (area, key, mods = {}) => area.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...mods }))
  /** What the browser does with an edit that nothing has prevented. */
  const native = (area, inputType, text, from = area.selectionStart, to = area.selectionEnd) => {
    if (!area.dispatchEvent(new InputEvent('beforeinput', { inputType, data: text, bubbles: true, cancelable: true }))) return
    if (from === to && !text) return
    area.setRangeText(text, from, to, 'end')
    area.dispatchEvent(new InputEvent('input', { inputType, data: text, bubbles: true }))
  }
  const type = (area, char) => press(area, char) && native(area, 'insertText', char)
  const step = (area, action) => {
    const before = state()
    const could = redoable.length
    press(area, action === 'undo' ? 'z' : 'y', { ctrlKey: true })
    if (action === 'undo') {
      if (state() === before) return false
      stats.undos++
      redoable.push(before)
      if (!past.includes(state())) fail('undo must lead to a text there was before', state())
    } else {
      if (!could) equal(state(), before, 'redo with nothing to redo must change nothing')
      else equal(state(), redoable.pop(), 'redo must lead back to where undo came from')
      if (could) stats.redos++
      return !!could
    }
    return true
  }
  const checkedText = []
  const painted = () => {
    const fresh = document.querySelector('#fresh')
    areas.forEach((area, i) => {
      const seen = `${hosts[i].scrollTop} ${area.value}`
      if (checkedText[i] === seen) return
      checkedText[i] = seen
      equal(texts[i], area.value, 'the app must hear of every edit')
      const lines = [...area.parentElement.querySelectorAll('.code-lines > div')]
      const first = Number(area.parentElement.querySelector('.code-lines').dataset.first)
      equal(lines.map((l) => l.textContent).join('\n'), area.value.split('\n').slice(first, first + lines.length).join('\n'), 'the lines shown must be those of the text')
      fresh.replaceChildren()
      const other = createEditor(fresh, { language: FIELDS[i], value: area.value, label: '', onInput() {} }).parentElement
      const same = [...other.querySelectorAll('.code-lines > div')].slice(first)
      const rows = Math.min(lines.length, same.length)
      equal(lines.slice(0, rows).map((l) => l.innerHTML).join('\n'), same.slice(0, rows).map((l) => l.innerHTML).join('\n'), 'the colors must be those of a fresh editor')
      fresh.replaceChildren()
      stats.painted++
    })
  }

  let index = -1
  try {
    for (const a of actions) {
      index++
      const area = areas[a.pane % 3]
      if (document.activeElement !== area) area.focus()
      const before = state()
      const value = area.value
      const [from, to] = [area.selectionStart, area.selectionEnd]
      const range = [a.from, a.to].map((n) => snap(value, n % (value.length + 1))).sort((a, b) => a - b)
      const outside = (rule) => {
        if (!area.value.startsWith(value.slice(0, from)) || !area.value.endsWith(value.slice(to)) || area.value.length < from + value.length - to)
          fail(rule, `was ${JSON.stringify(value)}, selected ${from} to ${to}\nis  ${JSON.stringify(area.value)}`)
      }
      now += a.wait ?? 0
      if (a.do === 'complete') for (const char of a.text) {
        type(area, char)
        if (state() !== past.at(-1)) past.push(state())
      }

      if (a.do === 'type') for (const char of a.text) {
        const [value, from, to] = [area.value, area.selectionStart, area.selectionEnd]
        type(area, char)
        if (area.value.slice(0, from) !== value.slice(0, from) || !area.value.endsWith(value.slice(to))) fail('typing must leave the rest alone', `${JSON.stringify(char)} in ${JSON.stringify(value)} at ${from} to ${to}\nis ${JSON.stringify(area.value)}`)
        if (state() !== before) past.push(state())
      }
      else if (a.do === 'select') area.setSelectionRange(...range)
      else if (a.do === 'caret') area.setSelectionRange(range[0], range[0])
      else if (a.do === 'enter') {
        if (press(area, 'Enter')) native(area, 'insertLineBreak', '\n')
        outside('Enter must leave the rest alone')
      } else if (a.do === 'tab' || a.do === 'complete') {
        const [typed, caret] = [area.value, area.selectionStart]
        press(area, 'Tab') // Indents, accepts a suggestion or expands an abbreviation.
        if (area.value !== typed && area.value !== `${typed.slice(0, caret)}  ${typed.slice(caret)}`) stats.accepted++
        if (!area.value.endsWith(value.slice(value.indexOf('\n', to) < 0 ? value.length : value.indexOf('\n', to)))) fail('Tab must leave later lines alone', area.value)
      } else if (a.do === 'outdent') {
        press(area, 'Tab', { shiftKey: true })
        equal(area.value.replace(/[ \t]/g, ''), value.replace(/[ \t]/g, ''), 'outdenting must only take spaces')
      } else if (a.do === 'arrow') press(area, a.key)
      else if (a.do === 'backspace' || a.do === 'delete') {
        const key = a.do === 'delete' ? 'Delete' : 'Backspace'
        for (let i = 0; i < a.times; i++) {
          const { value, selectionStart: s, selectionEnd: e } = area
          if (!press(area, key)) {} // The editor did it: both halves of an empty pair.
          else if (s !== e) native(area, `deleteContent${key === 'Delete' ? 'Forward' : 'Backward'}`, '')
          else if (key === 'Delete') native(area, 'deleteContentForward', '', s, s < value.length ? s + String.fromCodePoint(value.codePointAt(s)).length : s)
          else native(area, 'deleteContentBackward', '', s ? snap(value, s - 1) : s, s)
          past.push(state())
        }
      } else if (a.do === 'paste') {
        native(area, 'insertFromPaste', a.text)
        outside('pasting must leave the rest alone')
      } else if (a.do === 'drag') { // The browser reports two edits, one right after the other.
        const text = value.slice(from, to)
        native(area, 'deleteByDrag', '')
        past.push(state())
        const at = snap(area.value, a.to % (area.value.length + 1))
        native(area, 'insertFromDrop', text, at, at)
      } else if (a.do === 'compose') {
        area.dispatchEvent(new CompositionEvent('compositionstart'))
        let end = to
        for (const text of a.states) {
          area.setRangeText(text, from, end, 'end')
          end = from + text.length
          area.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', data: text, isComposing: true, bubbles: true }))
        }
        area.dispatchEvent(new CompositionEvent('compositionend'))
        outside('composing must leave the rest alone')
      } else if (a.do === 'comment') press(area, '/', { ctrlKey: true })
      else if (a.do === 'there and back') {
        press(area, a.key, { ctrlKey: a.key === '/' })
        past.push(state())
        const selects = a.key === '/' || value.slice(from, to).includes('\n')
        if (selects && area.value.length > value.length) {
          press(area, a.key, { ctrlKey: a.key === '/', shiftKey: a.key !== '/' })
          equal(area.value, value, `${a.key === '/' ? 'commenting' : 'indenting'} and back must change nothing`)
          stats.toggled++
        }
      } else if (a.do === 'move') {
        press(area, a.key, { altKey: true })
        equal(area.value.split('\n').sort().join('\n'), value.split('\n').sort().join('\n'), 'moving lines must keep every line')
        if (area.value !== value && area.selectionEnd - area.selectionStart === to - from) {
          past.push(state())
          press(area, a.key === 'ArrowUp' ? 'ArrowDown' : 'ArrowUp', { altKey: true })
          equal(area.value, value, 'moving lines and back must change nothing')
          equal(`${area.selectionStart} ${area.selectionEnd}`, `${from} ${to}`, 'moving lines and back must keep the selection')
        }
      } else if (a.do === 'undo' || a.do === 'redo') {
        for (let i = 0; i < a.times; i++) step(area, a.do)
        painted()
        continue
      }
      else if (a.do === 'replay') {
        const count = () => JSON.parse(history.save())[1].length
        const saved = history.save()
        const now = count()
        history.freeze(() => history.thaw(now))
        for (const area of areas) {
          area.value = `${area.value.slice(a.to % 7)}<other`
          area.dispatchEvent(new InputEvent('input'))
        }
        equal(history.save(), saved, 'a replay must not change what is saved')
        // Undo ends it first, and then takes one step back.
        if (a.to % 2 && now) {
          history.undo()
          equal(count(), now - 1, 'undo must end a replay')
          history.redo()
        } else history.settle()
        equal(state(), before, 'a replay must end where it was')
        for (let i = 0; i < a.times; i++) step(area, 'undo')
        const should = [state(), count()]
        for (const steps of [now, should[1]]) {
          history.freeze(() => {})
          area.value = 'something else'
          area.dispatchEvent(new InputEvent('input'))
          history.thaw(steps)
          if (areas.some((el) => el.readOnly)) fail('the editors must take text again')
          if (steps === now) equal(state(), before, 'a replay can end at any later step')
        }
        equal(state(), should[0], 'a replay must end where undo leads to')
        equal(count(), should[1], 'and at the same step')
        stats.replays++
        painted()
        continue
      }
      else if (a.do === 'scroll') {
        const root = hosts[a.pane % 3]
        root.scrollTop = a.to
        root.dispatchEvent(new Event('scroll'))
      } else if (a.do === 'reopen') { // The steps are saved, and go on in a new page.
        const saved = history.save()
        await mount()
        history.load(saved)
        equal(history.save(), saved, 'saved steps must load as they were')
      }
      if (state() !== before) {
        past.push(state())
        // There and back again is an edit too, but the text may be where it was.
        redoable = []
      } else if (['type', 'paste', 'drag', 'compose', 'there and back', 'move', 'backspace', 'delete', 'tab', 'complete'].includes(a.do) && redoable.length) {
        // Did that edit anything in between? Then nothing can be redone.
        const [, , undone] = JSON.parse(history.save())
        if (!undone.length) redoable = []
      }
      painted()
    }
    index++
    const end = state()
    for (const area of areas) area.blur()
    let count = 0
    while (JSON.parse(history.save())[1].length) { history.undo(); count++ }
    equal(state(), JSON.stringify(start), 'undoing everything must restore the start')
    while (count--) history.redo()
    equal(state(), end, 'redoing it must restore the end')
    painted()
    return { stats }
  } catch (error) {
    return { error: `${error.message}${index < actions.length ? `, in action ${index}` : ', at the end'}\n${error.detail ?? error.stack}` }
  }
}

const PIECES = {
  html: ['<', '>', '</', '"', "'", '<p>', '</p>', '<div class="a">', '<!--', '-->', '<!-- x -->', '<br>', '<style>', '</style>', '<script>', '</script>', '&amp;', 'ul>li*2', '<a href=x', 'bu', '!'],
  css: ['{', '}', '/*', '*/', '/* x */', 'a {', 'color: red;', ':', ';', '@media (width > 1px) {', 'm10', 'dis', '"', '#a'],
  js: ['(', ')', '[', ']', '{', '}', '`', '${', '"', "'", '//', '// x', '/*', '*/', '/[/]/g', 'let ', 'document.', 'que', '\\', 'a.b = 1', ' => {'],
  any: ['', ' ', '\n', '\n\n', '  ', '\t', '😀', '👨‍👩‍👧', 'e\u0301', '\u200d', '\r\n', '\r', '\u2028', '\u00a0', 'x', 'foo', '\ud800', '0'],
}
const piece = fc.oneof(...Object.values(PIECES).map((pieces) => fc.constantFrom(...pieces)))
const text = fc.array(piece, { maxLength: 6 }).map((p) => p.join(''))
const LONG = { html: '<p class="a">x &amp; y</p>\n<style>p { top: 1px }</style>\n<!-- c -->\n', css: '/* c */\na, b:hover {\n  color: red;\n}\n', js: 'const a = `x${b + 1}`\n// c\nif (a) { b.c = 2 }\n' }
/** Mostly short. Sometimes longer than the pane, so that not every line is rendered. */
const starts = fc.tuple(...FIELDS.map((f) => fc.oneof({ weight: 3, arbitrary: text }, { weight: 1, arbitrary: fc.tuple(fc.integer({ min: 1, max: 40 }), text).map(([n, t]) => LONG[f].repeat(n) + t) })))
  // As a <textarea> holds it.
  .map((all) => all.map((t) => t.replace(/\r\n?/g, '\n')))

const pane = fc.nat(2)
const at = fc.nat(5000)
const wait = fc.constantFrom(0, 0, 0, 1500)
const act = (weight, name, more = {}) => ({ weight, arbitrary: fc.record({ do: fc.constant(name), pane, ...more }) })
const actions = fc.array(fc.oneof(
  act(8, 'type', { text: text.map((t) => t.replace(/\s*[\r\n]\s*/g, ' ')), wait }),
  act(5, 'select', { from: at, to: at }),
  act(4, 'caret', { from: at, to: at }),
  act(4, 'enter', { wait }),
  act(4, 'tab'),
  act(2, 'outdent'),
  act(1, 'arrow', { key: fc.constantFrom('ArrowDown', 'ArrowUp', 'Escape') }),
  act(4, 'backspace', { times: fc.integer({ min: 1, max: 4 }), wait }),
  act(2, 'delete', { times: fc.integer({ min: 1, max: 4 }) }),
  act(3, 'paste', { text }),
  act(1, 'drag', { to: at }),
  act(2, 'compose', { states: fc.array(fc.constantFrom('', 'k', 'か', '漢字', '´', 'é'), { minLength: 1, maxLength: 3 }) }),
  act(3, 'comment'),
  act(2, 'there and back', { key: fc.constantFrom('/', 'Tab') }),
  act(2, 'move', { key: fc.constantFrom('ArrowUp', 'ArrowDown') }),
  act(6, 'undo', { times: fc.integer({ min: 1, max: 6 }) }),
  act(3, 'replay', { times: fc.nat(4), to: at }),
  act(5, 'redo', { times: fc.integer({ min: 1, max: 4 }) }),
  act(3, 'complete', { text: fc.constantFrom('<bu', '<p cl', 'ul>li*2', '!', 'a { dis', 'dis', ' m10', 'que', 'document.que', 'x.app', '"fo', '<input type="ch', 'a:ho', 'li:nth-c', '@med', 'a { color: re', 'var(--a', '--a: red') }),
  act(4, 'scroll', { to: fc.nat(3000) }),
  act(1, 'reopen'),
), { maxLength: 30, size: 'medium' })

test('fuzz: editing and undo keep every text intact', async (t) => {
  const total = {}
  await check(t, 150, fc.property(starts, actions, async (start, actions) => {
    const { error, stats } = await page.evaluate(([fields, start, actions]) => window.runCase(fields, start, actions), [FIELDS, start, actions])
    if (error) throw new Error(error)
    for (const key in stats) total[key] = (total[key] ?? 0) + stats[key]
  }))
  t.diagnostic(JSON.stringify(total))
})

test('the last lines are colored by what follows them, also when that is not rendered', async () => {
  const start = ['', '/* c */\na, b:hover {\n  color: red;\n}\n'.repeat(4), '']
  const actions = [{ do: 'select', pane: 1, from: 0, to: 1006 }, { do: 'paste', pane: 1, text: '' }, { do: 'undo', pane: 0, times: 1 }, { do: 'enter', pane: 1, wait: 0 }]
  const { error } = await page.evaluate(([fields, start, actions]) => window.runCase(fields, start, actions), [FIELDS, start, actions])
  if (error) throw new Error(error)
})
