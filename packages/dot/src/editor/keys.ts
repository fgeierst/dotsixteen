// Editing comforts for a plain <textarea>.
import { announce as say } from '../announce'
import { splice } from './splice'

export type Language = 'html' | 'css' | 'js' | 'md'

const INDENT = '  '
const PAIRS: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' }
const VOID_TAGS = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i
/** What to put around a line, and how to find it again. */
const COMMENTS: Record<Language, [string, string, RegExp, RegExp]> = {
  html: ['<!-- ', ' -->', /(?<=^\s*)<!-- ?/, / ?-->\s*$/],
  css: ['/* ', ' */', /(?<=^\s*)\/\* ?/, / ?\*\/\s*$/],
  js: ['// ', '', /(?<=^\s*)\/\/ ?/, /$/],
  md: ['<!-- ', ' -->', /(?<=^\s*)<!-- ?/, / ?-->\s*$/],
}

/** Replaces [start, end) and puts the selection at [from, to). */
export function replace(area: HTMLTextAreaElement, start: number, end: number, text: string, from = start + text.length, to = from) {
  splice(area, start, end, text)
  area.setSelectionRange(from, to)
  area.dispatchEvent(new InputEvent('input'))
}

const WAY_OUT = 'Press Escape, then Tab to leave the editor'
const LEAVING = 'Tab now leaves the editor'

/** Rewrites each selected line, and says which way it went, if given words for it. */
function mapLines(area: HTMLTextAreaElement, change: (lines: string[]) => string[], longer = '', shorter = '') {
  const { value, selectionStart: a, selectionEnd: b } = area
  const start = value.lastIndexOf('\n', a - 1) + 1
  // A selection that ends at the start of a line does not include that line.
  const last = b > a && value[b - 1] === '\n' ? b - 1 : b
  const end = value.indexOf('\n', last) < 0 ? value.length : value.indexOf('\n', last)
  const before = value.slice(start, end)
  const lines = before.split('\n')
  const after = change(lines)
  const text = after.join('\n')
  // Without a word, the key would seem to be broken, or the focus stuck.
  if (text === before) return say(WAY_OUT)
  const message = text.length > before.length ? longer : shorter
  if (message) say(message)
  if (a !== b) return replace(area, start, end, text, start, start + text.length)
  // The caret stays with its text, or at the end of the line.
  const body = (text.length < before.length ? text : before).trim()
  const caret = a === end ? text.length : a - start + text.indexOf(body) - before.indexOf(body)
  replace(area, start, end, text, start + Math.min(text.length, Math.max(0, caret)))
}

const indent = (lines: string[]) => lines.map((l) => (l ? INDENT + l : l))
const outdent = (lines: string[]) => lines.map((l) => l.replace(/^( {1,2}|\t)/, ''))

export const toggleComment = (area: HTMLTextAreaElement, language: Language) => mapLines(area, (lines) => {
  const [open, close, opened, closed] = COMMENTS[language]
  const used = lines.filter((l) => l.trim())
  if (used.length && used.every((l) => opened.test(l) && closed.test(l))) return lines.map((l) => l.replace(opened, '').replace(closed, ''))
  return lines.map((l) => (l.trim() ? l.replace(/^\s*/, `$&${open}`) + close : l))
}, 'Commented out', 'Uncommented')

function newLine(area: HTMLTextAreaElement) {
  const { value, selectionStart: a, selectionEnd: b } = area
  const line = value.slice(value.lastIndexOf('\n', a - 1) + 1, a)
  const pad = '\n' + /^[ \t]*/.exec(line)![0]
  const opens = /[{([]\s*$/.test(line) || (/<[a-z][^<>]*>$/i.test(line) && value.startsWith('</', b))
  const closes = /^(\s*[)\]}]|<\/)/.test(value.slice(b, b + 20))
  const text = pad + (opens ? INDENT : '')
  replace(area, a, b, opens && closes ? text + pad : text, a + text.length)
}

/** Returns true if it handled the typed character. */
function typed(area: HTMLTextAreaElement, char: string, language: Language): boolean {
  const { value, selectionStart: a, selectionEnd: b } = area
  const [before, after] = [value[a - 1] ?? '', value[b] ?? '']
  const close = PAIRS[char]
  if (a !== b) {
    if (!close) return false
    replace(area, a, b, char + value.slice(a, b) + close, a + 1, b + 1)
    return true
  }
  // Typing the closing character that is already there steps over it.
  if (after === char && /[)\]}"'`]/.test(char)) {
    area.setSelectionRange(a + 1, a + 1)
    return true
  }
  if (close && /^[\s)\]},;<>]?$/.test(after) && !(close === char && /[\w"'`\\]/.test(before))) {
    replace(area, a, a, char + close, a + 1)
    return true
  }
  if (char === '>' && language === 'html') {
    // Not inside a quoted attribute.
    const tag = /<([a-z][\w-]*)(?:\s(?:[^<>"']|"[^"]*"|'[^']*')*)?$/i.exec(value.slice(Math.max(0, a - 500), a))
    if (tag && before !== '/' && !VOID_TAGS.test(tag[1])) {
      replace(area, a, a, `></${tag[1]}>`, a + 1)
      say(`</${tag[1]}> added`) // Else it gets typed again.
      return true
    }
  }
  return false
}

/** Tab is moving the focus right now: it does that at once, after its keydown. */
let tabbing = false
addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return
  tabbing = true
  setTimeout(() => (tabbing = false))
}, true)

/** `tip`: where the way out is shown while the editor has the focus and Tab indents. Screen readers are told, so it is hidden from them. */
export function addKeys(area: HTMLTextAreaElement, language: Language, tip?: HTMLElement) {
  // Tab indents, so keyboard users need a way out (WCAG 2.1.2): Escape, then Tab.
  // Who comes by Tab is on the way through, and Tab goes on. It indents once something is typed.
  let [focused, leaving] = [false, false]
  const show = () => {
    const text = focused && !leaving ? WAY_OUT : ''
    if (tip && tip.textContent !== text) tip.textContent = text
    // For the ring: Tab goes on, as from any other control.
    area.toggleAttribute('data-leaving', leaving)
    // For the ring around it. Not with :has(): that has the browser look at the styles of all lines after each key press.
    area.closest('section')?.toggleAttribute('data-leaving', leaving)
  }
  area.addEventListener('blur', () => {
    focused = leaving = false
    show()
  })
  /** Nothing typed yet: Tab may have been meant to pass by. */
  let passing = false
  area.addEventListener('focus', () => {
    focused = passing = true
    leaving = tabbing
    show()
  })
  area.addEventListener('input', () => {
    passing = leaving = false
    show()
  })

  area.addEventListener('keydown', (e) => {
    if (e.isComposing || e.defaultPrevented || e.key === 'Shift') return
    if (e.key === 'Escape' && !leaving) {
      leaving = true
      say(LEAVING)
      show()
    }
    const mod = e.ctrlKey || e.metaKey
    const { value, selectionStart: a, selectionEnd: b } = area
    if (e.key === 'Tab' && !mod && !e.altKey && !leaving) {
      if (e.shiftKey) mapLines(area, outdent)
      else if (value.slice(a, b).includes('\n')) mapLines(area, indent)
      else {
        if (passing) say(WAY_OUT) // Indenting itself is not announced.
        replace(area, a, b, INDENT)
      }
    } else if (e.key === 'Enter' && !mod && !e.altKey) newLine(area)
    // # too: on a German keyboard, / needs Shift.
    else if (/^[/#]$/.test(e.key) && mod) toggleComment(area, language)
    else if (e.key === 'Backspace' && !mod && !e.altKey && a === b && a > 0 && PAIRS[value[a - 1]] === value[a] && value[a]) {
      replace(area, a - 1, a + 1, '')
    } else return
    e.preventDefault()
  })

  area.addEventListener('beforeinput', (e) => {
    if (e.inputType === 'insertText' && !e.isComposing && e.data?.length === 1 && typed(area, e.data, language)) e.preventDefault()
  })
}
