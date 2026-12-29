// The arrow keys go on in the next editor, as if all were one text. With Alt they move lines. Loaded with complete.ts,
// so like that it must not import code that the app itself uses.
import type { announce as Announce } from '../announce'
import type { replace as Replace } from './keys'
import type { most as Most } from './most'

/** How to come into an editor from the one above or below it: at this column of its first or last row. */
const entrances = new WeakMap<Element, (column: number, up: boolean) => void>()

type Tools = {
  /** Which row a character is in. */
  rowOf: (offset: number) => number
  /** Scrolls to the caret. */
  follow: () => void
  most: typeof Most
  replace: typeof Replace
  announce: typeof Announce
}

/** Swaps the selected lines with the one above or below them. They stay in their editor. */
function moveLines(area: HTMLTextAreaElement, up: boolean, { replace, announce }: Tools) {
  const { value, selectionStart: a, selectionEnd: b } = area
  const lines = value.split('\n')
  const lineOf = (offset: number) => value.slice(0, offset).split('\n').length - 1
  const first = lineOf(a)
  // A selection that ends at the start of a line does not include that line.
  const last = lineOf(b > a && value[b - 1] === '\n' ? b - 1 : b)
  const other = lines[up ? first - 1 : last + 1]
  // Without a word, the key would seem to be broken.
  if (other === undefined) return announce(up ? 'Already at the top' : 'Already at the bottom')
  const moved = lines.slice(first, last + 1)
  const start = lines.slice(0, up ? first - 1 : first).join('\n').length + (up ? +(first > 1) : +(first > 0))
  const text = (up ? [...moved, other] : [other, ...moved]).join('\n')
  const by = (other.length + 1) * (up ? -1 : 1)
  // Selected up to the start of the line below, which may now be the end of the text.
  replace(area, start, start + text.length, text, a + by, Math.min(b + by, value.length))
  const [from, to] = [first, last].map((line) => line + (up ? 0 : 2))
  announce(from === to ? `Moved to line ${from}` : `Moved to lines ${from} to ${to}`)
}

export function addArrows(area: HTMLTextAreaElement, scroller: HTMLElement, tools: Tools) {
  const { rowOf, follow, most } = tools

  /** Scrolls to the caret, and has painted what is there now, not only with the browser's own event. */
  const show = () => {
    follow()
    scroller.dispatchEvent(new Event('scroll'))
  }
  /** How many characters before this one are in the same row. */
  const columnOf = (offset: number) => {
    const row = rowOf(offset)
    return most(offset - area.value.slice(0, offset).lastIndexOf('\n') - 1, (n) => rowOf(offset - n) === row)
  }

  entrances.set(area, (column, up) => {
    const { value } = area
    const edge = up ? value.length : 0
    area.setSelectionRange(edge, edge)
    area.focus({ preventScroll: true })
    show() // Only what is painted can be measured.
    const row = rowOf(edge)
    const from = edge - columnOf(edge)
    const end = up || !value.includes('\n') ? value.length : value.indexOf('\n')
    const at = from + most(Math.min(column, end - from), (n) => rowOf(from + n) === row)
    area.setSelectionRange(at, at)
    show()
  })

  area.addEventListener('keydown', (e) => {
    const up = e.key === 'ArrowUp'
    if (!up && e.key !== 'ArrowDown' || e.defaultPrevented || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey) return
    // Not on a value: the app has turned it by now, or listed its options.
    if (e.altKey) {
      if (area.readOnly) return
      e.preventDefault()
      return moveLines(area, up, tools)
    }
    const caret = up ? area.selectionStart : area.selectionEnd
    if (rowOf(caret) !== rowOf(up ? 0 : area.value.length)) return
    // Not those that are hidden.
    const all = [...scroller.querySelectorAll('textarea')].filter((el) => entrances.has(el) && el.checkVisibility({ visibilityProperty: true }))
    if (all.length < 2) return
    e.preventDefault()
    entrances.get(all.at((all.indexOf(area) + (up ? -1 : 1)) % all.length)!)!(columnOf(caret), up)
  })
}
