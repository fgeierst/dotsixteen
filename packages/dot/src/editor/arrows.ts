// The arrow keys go on in the next editor, as if all were one text. Loaded when an editor is first focused,
// so like complete.ts it must not import code that the app itself uses.
import type { most as Most } from './most'

type Editor = {
  scroller: HTMLElement
  /** The row that a character is in. */
  rowOf: (offset: number) => number
  /** How many rows there are. */
  height: () => number
  /** Scrolls to the caret, and paints what is there now. */
  show: () => void
  most: typeof Most
}

/** How to come into an editor from the one above or below it: at this column of its first or last row. */
const entrances = new WeakMap<Element, (column: number, up: boolean) => void>()

export function addArrows(area: HTMLTextAreaElement, { scroller, rowOf, height, show, most }: Editor) {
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
    if (rowOf(caret) !== (up ? 0 : height() - 1)) return
    // Not those that are folded away.
    const all = [...scroller.querySelectorAll('textarea')].filter((el) => entrances.has(el) && el.checkVisibility({ visibilityProperty: true }))
    if (all.length < 2) return
    e.preventDefault()
    entrances.get(all.at((all.indexOf(area) + (up ? -1 : 1)) % all.length)!)!(columnOf(caret), up)
  })
}
