// Help for an on-screen keyboard: a layout for less room, and the keys that it lacks. Loads with the dots, a second
// after the start, because most people have no such keyboard.
import { element, icon, style } from './element'
import css from './keyboard.css?inline'
import { replace } from '@dotsixteen/dot/editor/keys'

/**
 * The symbols, by language, the most useful last: where there is less room the first ones go, and only the last one stays
 * when suggestions cover the others. What phones hide two levels deep counts for more. No closing brackets: they come by
 * themselves. A phone has room for the last six.
 */
const KEYS = { html: '!&-#./"=><', css: '@&%.(#;:{-', js: '"`[>;\'={(.', md: '|_!>(-`[*#' }
const NAMES: Record<string, string> = {
  '/': 'Slash', '=': 'Equals sign', '"': 'Quotation mark', '.': 'Dot', '>': 'Greater than', '<': 'Less than', '{': 'Opening brace', '}': 'Closing brace',
  ':': 'Colon', ';': 'Semicolon', '#': 'Hash', '-': 'Hyphen', '(': 'Opening parenthesis', '*': 'Asterisk', '`': 'Backtick', '[': 'Opening bracket',
  '!': 'Exclamation mark', '&': 'Ampersand', '@': 'At sign', '%': 'Percent sign', "'": 'Apostrophe', '|': 'Vertical bar', '_': 'Underscore',
}
const HIDE = 'M5 8.5l7 7 7-7'
const TAB = 'M2 12h15M11 6l6 6-6 6M22 5v14'

export function helpTyping() {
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
  const symbols = Object.entries(KEYS).flatMap(([language, keys]) => [...keys].map((key, i) => {
    const el = button(NAMES[key], key, () => press(key))
    el.dataset.in = language
    el.dataset.rank = `${keys.length - i}`
    return el
  }))
  const keys = element('div', { className: 'keys', role: 'group', ariaLabel: 'Typing help' }, button('Tab', icon(TAB), () => press('Tab')), ...symbols,
    button('Hide the keyboard', icon(HIDE), () => (document.activeElement as HTMLElement).blur(), 'key ink'))
  // Pressing keeps the caret in the editor.
  keys.addEventListener('mousedown', (e) => e.preventDefault())
  document.querySelector('header')!.append(keys)

  // Safari's ⌃ ⌄ above its keyboard reach only fields whose middle is on screen, and the other editors rarely are. So a
  // tiny field waits at each end of the sheet, and hands the focus on. Safari looks right after `focusin`: no timeout. Screen
  // readers do not need them, so they are hidden from those.
  let from = -1
  const areas = () => [...code.querySelectorAll('textarea')]
  const steps = [-1, 1].map((by) => {
    const el = element('input', { className: 'step', ariaHidden: 'true', hidden: true })
    el.addEventListener('focus', () => areas()[from + by]?.focus())
    return el
  })
  const offer = (target: EventTarget | null) => {
    if (steps.includes(target as HTMLInputElement)) return
    const at = areas().indexOf(target as HTMLTextAreaElement)
    if (at >= 0) from = at
    const off = at < 0 || !matchMedia('(pointer: coarse)').matches
    steps[0].hidden = off || at === 0
    steps[1].hidden = off || at === areas().length - 1
  }
  code.before(steps[0])
  code.after(steps[1])
  addEventListener('focusin', (e) => offer(e.target))
  addEventListener('focusout', (e) => offer(e.relatedTarget))
  offer(document.activeElement)

  // On a touch screen, a field with the focus has the keyboard. The height of the page would tell too, but Safari 27.3
  // does not report it reliably.
  const update = () => {
    const area = document.activeElement!
    const touch = matchMedia('(pointer: coarse)').matches
    const typing = touch && code.contains(area) && area.matches('textarea')
    app.toggleAttribute('data-typing', typing)
    app.toggleAttribute('data-keyboard', typing || (touch && area.matches('.title')))
    keys.dataset.for = area.closest('section')?.id ?? ''
    follow()
  }
  // Safari 27.3 makes the page shorter for its keyboard, and slides it up as well, which leaves a gap below the bar
  // (WebKit 332686). So while somebody types, the app is where the screen is. Not while they have zoomed in.
  const follow = () => {
    const view = visualViewport!
    const slid = app.hasAttribute('data-keyboard') && view.scale < 1.01 && view.pageTop > 0
    app.style.top = slid ? `${view.pageTop}px` : ''
    app.style.height = slid ? `${view.height}px` : ''
  }
  for (const type of ['resize', 'scroll']) visualViewport!.addEventListener(type, follow)
  addEventListener('scroll', follow)
  update()
  for (const type of ['focusin', 'focusout']) addEventListener(type, () => setTimeout(update))
}
