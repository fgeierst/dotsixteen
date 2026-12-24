// Help for an on-screen keyboard: room above it, and the keys that it lacks. Loads with the dots, a second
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

  // The keyboard covers the page, which then makes do with the part that is left. So do the dots, over a page that stays as it is.
  let wasOpen = false
  const fit = () => {
    const { height, offsetTop, scale } = visualViewport!
    // Zoomed in, less can be seen without any keyboard. Zoomed in a lot, somebody wants to look at something.
    const open = scale < 1.5 && document.documentElement.clientHeight - height * scale > MIN_HEIGHT
    const { style } = document.documentElement
    style.setProperty('--room', open ? `${height}px` : '')
    style.setProperty('--above', open ? `${offsetTop}px` : '')
    app.toggleAttribute('data-keyboard', open && !document.querySelector('dialog[open]'))
    // An iPad scrolls the page for its keyboard, and may leave it like that. Then nothing is where it looks to be.
    if (wasOpen && !open) scrollTo(0, 0)
    wasOpen = open
    app.toggleAttribute('data-typing', open && code.contains(document.activeElement))
  }
  for (const type of ['resize', 'scroll']) visualViewport!.addEventListener(type, fit)
  for (const type of ['focusin', 'focusout']) addEventListener(type, () => setTimeout(fit))
  fit()
}
