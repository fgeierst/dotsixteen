// All keys in one dialog, with a switch to turn off those that a screen reader, the browser or the system may need.
// It is kept in localStorage under `shortcuts`, for all dots.
import { styleMore } from './copied'
import { read } from './dots'
import { byKeyboard, closeOutside, element, icon, style } from './element'
import { ICONS } from './icons'
import css from './shortcuts.css?inline'
import { MAC } from './ui'

const KEY = 'shortcuts'
export const shortcutsOn = () => read(KEY) !== false

/** As it is written on the keys. */
export const withMod = (key: string) => `${MAC ? '⌘' : 'Ctrl'} ${key}`
/** The same, for where it is shown beside what it does. Nothing while it does not work. */
export const hintOf = (key: string) => (shortcutsOn() ? withMod(key) : undefined)

/** What it does, and one or more ways to press it. */
type Row = [string, ...string[]]
const CUSTOM: Row[] = [
  ['Dots and search', withMod('K')],
  ['View or hide source', withMod('U')],
  ['Format code', withMod('S')],
  ['Comment lines', withMod('/'), withMod('#')],
  ['Cut the line, with nothing selected', withMod('X')],
  ['Move lines', 'Alt ↑ ↓'],
  ['On a value: turn it, or list its options', 'Alt ↑ ↓'],
  ['On a number or color: ten steps', 'Shift Alt ↑ ↓'],
  ['Suggestions', 'Ctrl Space'],
  ['In the search: open a dot in a new tab', withMod('Enter')],
]
const FIXED: Row[] = [
  ['Undo', withMod('Z')],
  ['Redo', MAC ? '⇧ ⌘ Z' : 'Shift Ctrl Z', 'Ctrl Y'],
  ['Take a suggestion', 'Tab or Enter'],
  ['Expand an abbreviation or indent', 'Tab'],
  ['Outdent', 'Shift Tab'],
  ['Leave an editor', 'Escape, then Tab'],
]

/** All in CUSTOM. */
function isCustom(e: KeyboardEvent) {
  const key = e.key.toLowerCase()
  return e.ctrlKey || e.metaKey ? /^([kusx/# ]|enter)$/.test(key) : e.altKey && /^arrow(up|down)$/.test(key)
}

/** Tooltips that name a key, as they are in the page. */
const titles = new Map<HTMLElement, string>()
function showTitles() {
  const on = shortcutsOn()
  for (const el of document.querySelectorAll<HTMLElement>('.logo, [role=separator], .knob')) {
    const title = titles.get(el) ?? el.title
    titles.set(el, title)
    el.title = on ? title : title.replace(/ \(Ctrl or ⌘ \w\)| In the code: .*/, '')
  }
}

export function addShortcuts() {
  // Ahead of all others. The key itself goes on to whoever else wants it.
  addEventListener('keydown', (e) => {
    if (isCustom(e) && !shortcutsOn()) e.stopImmediatePropagation()
  }, true)
  addEventListener('shortcuts', showTitles)
  // Switched in another tab.
  addEventListener('storage', (e) => {
    if (e.key === KEY) dispatchEvent(new Event('shortcuts'))
  })
  showTitles()
}

function setShortcuts(on: boolean) {
  try {
    if (on) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, 'false')
  } catch {
    return false // Storage is blocked.
  }
  dispatchEvent(new Event('shortcuts'))
  return true
}

const table = (rows: Row[]) => element('dl', {}, ...rows.map(([what, ...keys]) =>
  element('div', {}, element('dt', {}, what), element('dd', {}, ...keys.flatMap((key, i) => [...(i ? [' or '] : []), element('kbd', {}, key)])))))

let dialog: HTMLDialogElement | undefined

export function openShortcuts(report: (problem: string) => void) {
  if (!dialog) {
    styleMore()
    style(css)
    const exit = element('button', { type: 'button', className: 'close', ariaLabel: 'Close', title: 'Close' }, icon(ICONS.close))
    const box = element('input', { id: 'shortcuts-on', type: 'checkbox', role: 'switch' })
    box.setAttribute('aria-describedby', 'shortcuts-note')
    const custom = table(CUSTOM)
    const made = dialog = element('dialog', { className: 'more shortcuts', ariaLabel: 'Keyboard shortcuts' },
      element('h2', {}, 'Keyboard shortcuts'), exit,
      element('div', { className: 'switch' }, element('label', { htmlFor: box.id }, 'Custom shortcuts'), box,
        element('p', { id: 'shortcuts-note' }, 'Turn them off if your screen reader, browser or system needs the same keys. You can still get here with the logo.')),
      custom, element('h3', {}, 'Always on'), table(FIXED))
    closeOutside(made)
    exit.addEventListener('click', () => made.close())
    const show = () => {
      box.checked = shortcutsOn()
      custom.toggleAttribute('data-off', !box.checked)
    }
    box.addEventListener('change', () => {
      if (!setShortcuts(box.checked)) report('Not changed: the browser does not allow storage')
      show()
    })
    addEventListener('shortcuts', show)
    show()
    document.querySelector('main')!.before(made)
  }
  dialog.toggleAttribute('data-still', byKeyboard())
  dialog.showModal()
}
