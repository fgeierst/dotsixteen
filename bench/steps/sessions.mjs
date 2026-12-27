// Sessions to compress: somebody writes dots, in the real undo history and with the real keys of the editor, in Chromium.
// They mistype, pause, take suggestions, go back to change things, turn numbers on the knob, and paste.
//   dev: the model in steps.ts was tuned with these. holdout: only measured, with other code and other people.
import { readdirSync, readFileSync } from 'node:fs'
import { bundle } from '../../test/fuzz.mjs'
import { launch } from '../lib/browser.mjs'

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
const core = 'apps/dotsixteen/src/core'
const STYLES = {
  dev: ['options.css', 'follow.css', 'keyboard.css'].map((f) => read(`${core}/${f}`)),
  holdout: ['account.css', 'errors.css'].map((f) => read(`${core}/${f}`)),
}
const PAGE = { dev: read('apps/dotsixteen/embed/index.html'), holdout: read('apps/dotsixteen/index.html').slice(0, 2500) }

/** Runs in the page. `person`: how often things happen, for each word. */
function write({ code, person, seed }) {
  let now = 1e12
  Date.now = () => now
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
  const chance = (p) => random() < p
  const pick = (n) => Math.floor(random() * n)
  const { createAppHistory, addKeys } = window.Steps
  const history = createAppHistory()
  document.body.replaceChildren()
  const areas = Object.fromEntries(Object.keys(code).map((field) => {
    const area = document.body.appendChild(document.createElement('textarea'))
    history.add(area, field)
    addKeys(area, field)
    return [field, area]
  }))
  const put = (area, text, from, to = from) => {
    area.setRangeText(text, from, to, 'end')
    area.dispatchEvent(new InputEvent('input'))
  }
  const key = (area, name) => {
    now += 60 + pick(200)
    const [from, to] = [area.selectionStart, area.selectionEnd]
    if (!area.dispatchEvent(new KeyboardEvent('keydown', { key: name, cancelable: true }))) return
    if (name === 'Backspace') return from === to ? from && put(area, '', from - 1, from) : put(area, '', from, to)
    if (area.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: name, cancelable: true }))) put(area, name, from, to)
  }
  /** Types `text` from `from` on to `to`, whatever the editor adds by itself. Returns how far it got, which can be past an indent. */
  const type = (area, text, from, to) => {
    let i = from
    while (i < to) {
      const caret = area.selectionStart
      const rest = area.value.slice(caret)
      const closer = /^\n[ \t]*(?=[)\]}]|<\/)/.exec(text.slice(i))?.[0]
      // Past a closing bracket, tag or line that is there already.
      const known = text[i] === '\n' ? closer && rest.startsWith(closer) && closer : /^([)\]}"'`]|<\/\w+>)/.exec(text.slice(i))?.[0]
      if (known && rest.startsWith(known)) {
        area.setSelectionRange(caret + known.length, caret + known.length)
        i += known.length
        continue
      }
      if (text[i] === '\n') {
        key(area, 'Enter')
        const pad = /^[ \t]*/.exec(text.slice(++i))[0]
        const has = area.selectionStart - area.value.lastIndexOf('\n', area.selectionStart - 1) - 1
        if (text[i + pad.length] !== '\n') for (let n = has; n > pad.length; n--) key(area, 'Backspace')
        for (let n = has; n < pad.length; n++) key(area, ' ')
        i += pad.length
        continue
      }
      const word = /^\w{4,}/.exec(text.slice(i))?.[0]
      if (word && !/\w/.test(text[i - 1] ?? '') && chance(person.suggestions)) {
        for (const c of word.slice(0, 3)) key(area, c)
        now += 300
        put(area, word.slice(3), area.selectionStart)
        i += word.length
        continue
      }
      if (/\w/.test(text[i]) && chance(person.typos)) {
        const wrong = [...text.slice(i, i + 1 + pick(4)).replace(/\W.*/s, '')]
        const at = pick(wrong.length)
        if (chance(0.5) && wrong.length > 1) [wrong[0], wrong[1]] = [wrong[1], wrong[0]]
        else wrong[at] = 'etaoinsrhldcum'[pick(14)]
        for (const c of wrong) key(area, c)
        now += 300
        for (const _ of wrong) key(area, 'Backspace')
      }
      if (chance(person.pauses)) now += 1500
      key(area, text[i])
      i++
    }
    return i
  }
  const go = (area, at) => {
    now += 1500
    area.focus()
    area.setSelectionRange(at, at)
  }
  /** Something small, somewhere, which is changed and mostly changed back. */
  const tinker = (area) => {
    const text = area.value
    const numbers = [...text.matchAll(/\d+(\.\d+)?/g)]
    const words = [...text.matchAll(/[a-z]\w{2,}/gi)]
    const kind = random()
    if (kind < 0.45 && numbers.length) {
      const { index, 0: number } = numbers[pick(numbers.length)]
      const of = {}
      let last = number
      for (let i = 1 + pick(4); i; i--) {
        go(area, index)
        history.hold(area, of)
        const next = chance(0.3) ? number : String(Math.max(0, Math.round(number * (0.5 + random()) * 10) / 10))
        for (const step of [String(pick(99)), next]) {
          put(area, step, index, index + last.length)
          last = step
        }
        history.hold()
      }
    } else if (kind < 0.7 && words.length) {
      const { index, 0: word } = words[pick(words.length)]
      go(area, index + word.length)
      for (const _ of word) key(area, 'Backspace')
      const other = words[pick(words.length)][0]
      for (const c of other) key(area, c)
      now += 2000
      for (const _ of other) key(area, 'Backspace')
      for (const c of word) key(area, c)
    } else if (kind < 0.85) {
      // A line for trying something out, such as a log.
      const at = text.indexOf('\n', pick(text.length))
      if (at < 0 || !words.length) return
      const line = `${words[pick(words.length)][0]}(${words[pick(words.length)][0]})`
      go(area, at)
      put(area, '\n', at)
      for (const c of line) key(area, c)
      now += 4000
      put(area, '', at, area.selectionStart + (area.value[area.selectionStart] === ')' ? 1 : 0))
    } else {
      // Takes lines out, and puts them somewhere else and back.
      const lines = text.split('\n')
      const from = pick(lines.length)
      const cut = `${lines.slice(from, from + 1 + pick(4)).join('\n')}\n`
      const at = text.indexOf(cut)
      if (at < 0) return
      go(area, at)
      put(area, '', at, at + cut.length)
      now += 2000
      put(area, cut, at)
    }
  }

  for (const [field, text] of Object.entries(code)) {
    const area = areas[field]
    if (chance(person.pastes)) {
      // From elsewhere, and then formatted.
      go(area, 0)
      put(area, text.replace(/^ +/gm, (pad) => pad.repeat(2)).replace(/ = /g, '='), 0)
      now += 3000
      put(area, text, 0, area.value.length)
    } else {
      go(area, 0)
      for (let from = 0; from < text.length;) {
        const to = text.indexOf('\n', from) + 1 || text.length
        from = type(area, text, from, to)
        if (chance(person.tinkers)) {
          const caret = area.selectionStart
          const before = area.value
          tinker(area)
          if (area.value === before) go(area, caret)
          else go(area, caret + area.value.length - before.length)
        }
      }
      if (area.selectionStart < area.value.length) put(area, '', area.selectionStart, area.value.length)
    }
    for (let i = 0; i < person.tinkers * 40; i++) tinker(areas[Object.keys(code)[pick(Object.keys(code).indexOf(field) + 1)]])
  }
  for (let i = 0; i < person.undone; i++) history.undo()
  return { ...history.steps(), saved: history.save() }
}

const PEOPLE = {
  dev: [
    { typos: 0.02, pauses: 0.01, suggestions: 0.1, tinkers: 0.15, pastes: 0, undone: 0 },
    { typos: 0.05, pauses: 0.03, suggestions: 0, tinkers: 0.4, pastes: 0.3, undone: 8 },
  ],
  holdout: [
    { typos: 0.03, pauses: 0.02, suggestions: 0.2, tinkers: 0.25, pastes: 0.15, undone: 0 },
    { typos: 0.04, pauses: 0.01, suggestions: 0.05, tinkers: 0.6, pastes: 0, undone: 3 },
  ],
}

/** `name`, and what history.steps() gives, with `saved`, as the browser stores it now. */
export async function sessions(set) {
  const { js } = await bundle('Steps', `
    export { createAppHistory } from '/packages/dot/src/editor/app-history.ts'
    export { addKeys } from '/packages/dot/src/editor/keys.ts'`)
  const browser = await launch()
  const page = await browser.newPage()
  page.on('pageerror', (e) => { throw e })
  await page.addScriptTag({ content: js })
  const from = `bench/types/${set}/`
  const files = readdirSync(new URL(`../../${from}`, import.meta.url))
  const all = []
  for (const [i, file] of files.entries())
    for (const [p, person] of PEOPLE[set].entries()) {
      const code = { html: PAGE[set], css: STYLES[set][i % STYLES[set].length], js: read(from + file), md: '' }
      all.push({ name: `${file.replace('.js', '')} ${p + 1}`, ...await page.evaluate(write, { code, person, seed: i * 100 + p + (set === 'dev' ? 1 : 7777) }) })
    }
  await browser.close()
  return all
}
