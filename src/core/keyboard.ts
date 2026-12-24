// Help for an on-screen keyboard: a layout for less room, and the keys that it lacks. Loads with the dots, a second
// after the start, because most people have no such keyboard.
import type { App } from './commands'
import { element, icon, style } from './element'
import css from './keyboard.css?inline'

/** Anything smaller is not a keyboard, but a toolbar of the browser. */
const MIN_HEIGHT = 120

/** What they enter, look like and are called. */
const KEYS = [
  ['Tab', '⇥', 'Tab'],
  ['{', '{', 'Opening brace'],
  ['}', '}', 'Closing brace'],
  [':', ':', 'Colon'],
  [';', ';', 'Semicolon'],
  ['#', '#', 'Hash'],
  ['.', '.', 'Dot'],
  ['-', '-', 'Hyphen'],
]
const STEPS = [
  ['undo', 'Undo', 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11'],
  ['redo', 'Redo', 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13'],
] as const

export function helpTyping({ history, move, replace }: App) {
  style(css)
  const app = document.querySelector<HTMLElement>('#app')!
  const code = document.querySelector('.code-sheet')!

  const button = (name: string, look: Node | string, run: () => void) => {
    const el = element('button', { type: 'button', ariaLabel: name }, look)
    el.addEventListener('click', run)
    return el
  }
  const steps = STEPS.map(([action, name, path]) => button(name, icon(path), () => move(action)))
  // Not `disabled`: that would drop the focus at the last step.
  history.watch(() => STEPS.forEach(([action], i) => (steps[i].ariaDisabled = String(!history.can(action)))))

  /** Acts on the editor as the key does: pairs close, Tab accepts a suggestion. */
  const press = (key: string) => {
    const area = document.activeElement as HTMLTextAreaElement
    const { selectionStart: a, selectionEnd: b } = area
    if (key === 'Tab') area.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }))
    else if (area.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: key, cancelable: true }))) replace(area, a, b, key)
  }
  const keys = element('div', { className: 'keys', role: 'group', ariaLabel: 'Typing help' }, ...steps, ...KEYS.map(([key, look, name]) => button(name, look, () => press(key))))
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
    app.toggleAttribute('data-typing', open && code.contains(document.activeElement))
  }
  addEventListener('resize', update)
  for (const type of ['focusin', 'focusout']) addEventListener(type, () => setTimeout(update))
}
