// The arrow keys go on in the next editor, as if all were one text. Loaded with complete.ts,
// so like that it must not import code that the app itself uses.
import type { announce as Announce } from '../announce'
import type { replace as Replace } from './keys'
import { addLines } from './lines'
import type { most as Most } from './most'

/** How to come into an editor from the one above or below it: at this column of its first or last row. */
const entrances = new WeakMap<Element, (column: number, up: boolean) => void>()

/**
 * `rowOf` says which row a character is in, and `follow` scrolls to the caret.
 * One by one and not as an object, whose names would be in the code that the app starts with.
 */
export function addArrows(area: HTMLTextAreaElement, scroller: HTMLElement, rowOf: (offset: number) => number, follow: () => void, most: typeof Most, replace: typeof Replace, announce: typeof Announce) {
  addLines(area, { replace, announce })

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
    if (!up && e.key !== 'ArrowDown' || e.defaultPrevented || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return
    const caret = up ? area.selectionStart : area.selectionEnd
    if (rowOf(caret) !== rowOf(up ? 0 : area.value.length)) return
    // Not those that are hidden.
    const all = [...scroller.querySelectorAll('textarea')].filter((el) => entrances.has(el) && el.checkVisibility({ visibilityProperty: true }))
    if (all.length < 2) return
    e.preventDefault()
    entrances.get(all.at((all.indexOf(area) + (up ? -1 : 1)) % all.length)!)!(columnOf(caret), up)
  })
}
