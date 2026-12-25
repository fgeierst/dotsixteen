// Help for an on-screen keyboard: a layout for less room, and the keys that it lacks. Loads with the dots, a second
// after the start, because most people have no such keyboard.
import type { App } from './commands'
import { element, icon, style } from './element'
import css from './keyboard.css?inline'

/** Anything smaller is not a keyboard, but a toolbar of the browser. */
const MIN_HEIGHT = 120

/** What they enter, look like and are called, and in which language. Without one, in all. The last ones stay when suggestions cover the others. */
const KEYS = [
  ['Tab', '⇥', 'Tab'],
  ['/', '/', 'Slash', 'html'],
  ['=', '=', 'Equals sign', 'html'],
  ['"', '"', 'Quotation mark', 'html'],
  ['.', '.', 'Dot', 'html'],
  ['>', '>', 'Greater than', 'html'],
  ['<', '<', 'Less than', 'html'],
  ['{', '{', 'Opening brace', 'css'],
  ['}', '}', 'Closing brace', 'css'],
  [':', ':', 'Colon', 'css'],
  [';', ';', 'Semicolon', 'css'],
  ['#', '#', 'Hash', 'css'],
  ['-', '-', 'Hyphen', 'css'],
  ['{', '{', 'Opening brace', 'js'],
  ['}', '}', 'Closing brace', 'js'],
  ['(', '(', 'Opening parenthesis', 'js'],
  ['=', '=', 'Equals sign', 'js'],
  [';', ';', 'Semicolon', 'js'],
  ['.', '.', 'Dot', 'js'],
  ['#', '#', 'Hash', 'md'],
  ['-', '-', 'Hyphen', 'md'],
  ['*', '*', 'Asterisk', 'md'],
  ['`', '`', 'Backtick', 'md'],
  ['[', '[', 'Opening bracket', 'md'],
  ['(', '(', 'Opening parenthesis', 'md'],
]
const HIDE = 'M6 9l6 6 6-6'

export function helpTyping({ replace }: App) {
  style(css)
  const app = document.querySelector<HTMLElement>('#app')!
  const code = document.querySelector('.code-sheet')!

  const button = (name: string, look: Node | string, run: () => void, className = 'key') => {
    const el = element('button', { type: 'button', ariaLabel: name, className }, look)
    el.addEventListener('click', run)
    return el
  }

  /** Acts on the editor as the key does: pairs close, Tab accepts a suggestion. */
  const press = (key: string) => {
    const area = document.activeElement as HTMLTextAreaElement
    const { selectionStart: a, selectionEnd: b } = area
    if (key === 'Tab') area.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }))
    else if (area.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: key, cancelable: true }))) replace(area, a, b, key)
  }
  const keys = element('div', { className: 'keys', role: 'group', ariaLabel: 'Typing help' }, ...KEYS.map(([key, look, name, language]) => {
    const el = button(name, look, () => press(key))
    if (language) el.dataset.in = language
    return el
  }), button('Hide the keyboard', icon(HIDE), () => (document.activeElement as HTMLElement).blur(), 'key dark'))
  // Pressing keeps the caret in the editor.
  keys.addEventListener('mousedown', (e) => e.preventDefault())
  document.querySelector('header')!.append(keys)

  // The browser makes the page shorter (`interactive-widget` in index.html), but does not say why.
  let [width, full, open] = [innerWidth, innerHeight, false]
  const update = () => {
    // Turned around: the keyboard stays as it was, and there is a new height to compare with.
    if (innerWidth !== width) [width, full] = [innerWidth, innerHeight + (open ? MIN_HEIGHT + 1 : 0)]
    full = Math.max(full, innerHeight)
    // With a mouse, somebody has only made the window smaller.
    open = full - innerHeight > MIN_HEIGHT && matchMedia('(pointer: coarse)').matches
    app.toggleAttribute('data-keyboard', open && !document.querySelector('dialog[open]'))
    const area = document.activeElement!
    app.toggleAttribute('data-typing', open && code.contains(area) && area.matches('textarea'))
    keys.dataset.for = area.closest('section')?.id ?? ''
  }
  addEventListener('resize', update)
  for (const type of ['focusin', 'focusout']) addEventListener(type, () => setTimeout(update))
}
