// Help for an on-screen keyboard: a layout for less room, and the keys that it lacks. Loads with the dots, a second
// after the start, because most people have no such keyboard.
import type { App } from './commands'
import { element, icon, style } from './element'
import css from './keyboard.css?inline'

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

  // On a touch screen, a field with the focus has the keyboard. The height of the page would tell too, but Safari 27.3
  // does not report it reliably.
  const update = () => {
    const area = document.activeElement!
    const touch = matchMedia('(pointer: coarse)').matches
    const typing = touch && code.contains(area) && area.matches('textarea')
    app.toggleAttribute('data-typing', typing)
    app.toggleAttribute('data-keyboard', typing || (touch && area.matches('.title')))
    keys.dataset.for = area.closest('section')?.id ?? ''
  }
  update()
  for (const type of ['focusin', 'focusout']) addEventListener(type, () => setTimeout(update))
}
