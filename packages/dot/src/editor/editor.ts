// A code editor in three elements: a native <textarea> with invisible text, which
// gives us editing, IME, touch and screen reader support; below it the visible
// lines, highlighted; and their numbers. A keystroke rewrites the lines whose colors
// or text changed (mostly one), however long the document is.
import { announce } from '../announce'
import type { MembersAt } from './complete'
import { createHistory, type History } from './history'
import { addKeys, replace, type Language } from './keys'
import { most } from './most'
import { typing } from './splice'
import { GROUPS } from './languages'
import { createTokenizer } from './tokenize'

/** Lines rendered beyond each edge, so that scrolling does not outrun rendering. */
const OVERSCAN = 5
/** Lines kept between the caret and the edges after an edit of ours. A sticky heading fits in. */
const MARGIN = 3

/** Added to the color of a character that belongs to a value with options, see options.ts. */
const OPTION = 16
/** Set after the start: adds the above to `colors`, which has a number for each character of text[from, to), see GROUPS. */
export const marking: { mark?: (text: string, from: number, to: number, colors: Uint8Array, language: Language) => void } = {}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;' }
const escape = (s: string) => s.replace(/[&<]/g, (c) => ESCAPES[c])

/** `scroller` is what the lines scroll in. Several editors can share one. */
type Options = { scroller?: HTMLElement; language: Language; value: string; label: string; placeholder?: string; describedBy?: string; /** Where to show how to leave with the keyboard. */ tip?: HTMLElement; onInput: (value: string) => void; history?: History; onMove?: (action: 'undo' | 'redo') => void; membersAt?: MembersAt; signal?: AbortSignal }

export function createEditor(host: HTMLElement, { scroller = host, language, value, label, placeholder = '', describedBy, tip, onInput, history = createHistory(), onMove, membersAt, signal }: Options) {
  const area = document.createElement('textarea')
  area.value = value
  area.setSelectionRange(0, 0)
  area.setAttribute('autocomplete', 'off')
  // Prose gets the help that code does not want.
  const prose = language === 'md'
  if (!prose) {
    area.spellcheck = false
    area.autocapitalize = 'off'
    area.setAttribute('autocorrect', 'off')
  }
  area.setAttribute('aria-label', label)
  area.placeholder = placeholder
  if (describedBy) area.setAttribute('aria-describedby', describedBy)

  const layer = (className: string) => {
    const el = document.createElement('div')
    el.className = className
    el.ariaHidden = 'true'
    return el
  }
  const gutter = layer('code-gutter')
  const lines = layer('code-lines')
  const ruler = layer('code-ruler')
  const root = document.createElement('div')
  root.className = 'code'
  root.append(gutter, lines, ruler, area)
  host.append(root)

  const tokenize = createTokenizer(language)
  let text = ''
  let starts: number[] = []
  /** The row that each line starts in, and how many there are. A long line has several. */
  let rows: number[] = [0]
  let tall = 0
  /** How many characters surely fit in a row. Until it is known, all. */
  let columns = Infinity
  let ruled = ''
  /** Rows of the lines that may not fit in one. */
  let known = new Map<string, number>()
  let painted: string[] = []
  let paintedNumbers = ''
  let first = 0
  let last = -1
  // Read outside of typing, so that a keystroke never forces a layout.
  let scrollTop = 0
  let height = 600
  let lineHeight = 23
  /** Where the first line is in what scrolls. */
  let top = 0

  /** The lines in view, and some beyond. The same number twice if there are none. */
  const window = (beyond = 0) => {
    const [from, to] = [scrollTop - beyond * lineHeight, scrollTop + height + (beyond + 1) * lineHeight].map((y) => Math.floor((y - top) / lineHeight))
    const end = from < rows.at(-1)! ? lineAt(to - 1) + 1 : starts.length
    return [from < rows.at(-1)! ? lineAt(from) : starts.length, to > 0 ? end : 0]
  }
  /** The line that has this row, or the nearest one. */
  const lineAt = (row: number) => most(starts.length - 1, (line) => rows[line] <= row)
  /** Where a line ends, without its line break. */
  const endOf = (line: number) => (starts[line + 1] ?? text.length + 1) - 1

  /** Counts the rows. Only lines that may not fit in one are measured, once each: that forces a layout. */
  const count = () => {
    const plain = !/[^\x20-\x7e\n]/.test(text)
    const long = new Map<number, string>()
    for (let i = 0; i < starts.length; i++) {
      const end = endOf(i)
      if (end - starts[i] <= columns && (plain || columns === Infinity)) continue
      const line = text.slice(starts[i], end)
      if (line.length > columns || /[^\x20-\x7e]/.test(line)) long.set(i, line)
    }
    const fresh = columns === Infinity ? [] : [...new Set(long.values())].filter((line) => !known.has(line))
    if (fresh.length) {
      ruler.replaceChildren(...fresh.map((line) => {
        const el = document.createElement('div')
        el.textContent = line
        return el
      }))
      const heights = [...ruler.children].map((el) => el.getBoundingClientRect().height)
      ruler.replaceChildren()
      fresh.forEach((line, i) => known.set(line, Math.max(1, Math.round(heights[i] / lineHeight))))
    }
    // Forgets the lines that are gone.
    known = new Map([...long.values()].filter((line) => known.has(line)).map((line) => [line, known.get(line)!]))
    rows = [0]
    for (let i = 0; i < starts.length; i++) rows.push(rows[i] + (long.has(i) ? known.get(long.get(i)!) ?? 1 : 1))
    // Its height is set, not measured, so that a key press never lays out what is around it.
    // Not by a custom property: all of the text would inherit it, and be laid out again.
    if (rows.at(-1) !== tall) root.style.height = `calc(${(tall = rows.at(-1)!)} * 1lh + 1.5rem)`
  }

  const paint = () => {
    ;[first, last] = window(OVERSCAN)
    const from = starts[first] ?? text.length
    const to = starts[last] ?? text.length
    // The color of each visible character. Nested tokens come after their parent and win.
    const colors = new Uint8Array(to - from)
    for (const [start, end, group] of tokenize(text, from, to)) {
      if (end > from) colors.fill(GROUPS.indexOf(group) + 1, Math.max(0, start - from), end - from)
    }

    marking.mark?.(text, from, to, colors, language)

    const next: string[] = []
    for (let i = first; i < last; i++) {
      const end = endOf(i)
      let html = ''
      for (let at = starts[i]; at < end; ) {
        const color = colors[at - from]
        let stop = at + 1
        while (stop < end && colors[stop - from] === color) stop++
        const piece = escape(text.slice(at, stop))
        html += color ? `<b class="${GROUPS[color % OPTION - 1] ?? ''}${color < OPTION ? '' : ' option'}">${piece}</b>` : piece
        at = stop
      }
      next.push(html)
    }
    while (lines.childElementCount > next.length) lines.lastChild!.remove()
    next.forEach((html, i) => {
      const line = lines.children[i] ?? lines.appendChild(document.createElement('div'))
      if (html !== painted[i]) line.innerHTML = html
    })
    painted = next
    if (lines.dataset.start !== String(from)) lines.dataset.start = String(from)

    let numbers = ''
    for (let i = first; i < last; i++) numbers += i + 1 + '\n'.repeat(rows[i + 1] - rows[i])
    const y = `${rows[first]}lh`
    if (numbers !== paintedNumbers || lines.style.top !== y) {
      gutter.textContent = paintedNumbers = numbers
      root.style.setProperty('--digits', String(String(starts.length).length))
      // Not on the root: the browser would lay out the whole text again.
      for (const el of [gutter, lines]) el.style.top = y
      lines.dataset.first = String(first)
    }
  }

  const update = () => {
    text = area.value
    starts = [0]
    for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1)
    count()
    paint()
  }

  /** Paints again only when the rendered lines no longer cover the view. */
  const reveal = () => {
    const [from, to] = window()
    if (from < first || to > last) paint()
  }

  /** The row that a character is in. Measured only in a line that has several. */
  const rowOf = (offset: number) => {
    const line = starts.findLastIndex((start) => start <= offset)
    const at = rows[line + 1] > rows[line] + 1 && (rectAt(offset) ?? rectAt(offset - 1)) // The end of a line has no character.
    return at ? rows[line] + Math.floor((at.top - lines.children[line - first].getBoundingClientRect().top) / lineHeight) : rows[line]
  }

  /** Brings the caret into view. The browser only does that after its own edits. */
  const follow = () => {
    const y = top + rowOf(area.selectionEnd) * lineHeight
    // Where only a few lines fit, less below it: else the caret itself would go out at the top, or under the heading.
    const below = Math.max(1, Math.min(MARGIN, height / lineHeight - 2)) * lineHeight
    const to = Math.max(0, Math.min(scrollTop, y - MARGIN * lineHeight), y + below - height)
    if (to !== scrollTop) scroller.scrollTop = to
  }

  area.addEventListener('input', (e) => {
    update()
    onInput(text)
    if (!e.isTrusted) follow()
  })
  scroller.addEventListener('scroll', () => {
    scrollTop = scroller.scrollTop
    reveal()
  })
  const resized = new ResizeObserver(() => {
    const seen = height
    height = scroller.clientHeight
    if (!height) return // Not shown now.
    scrollTop = scroller.scrollTop
    lineHeight = parseFloat(getComputedStyle(area).lineHeight) || lineHeight
    // Other sizes of the text or the window break lines elsewhere.
    const style = getComputedStyle(ruler)
    const width = ruler.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    // A space is the widest, see word-spacing in app.css.
    ruler.innerHTML = `<span>${' '.repeat(50)}</span>`
    const letter = ruler.firstElementChild!.getBoundingClientRect().width / 50
    ruler.replaceChildren()
    const now = [width, letter, lineHeight].join()
    if (now !== ruled && width > 0 && letter) {
      ruled = now
      columns = Math.max(1, Math.floor(width / letter - 0.01))
      known.clear()
      count()
      paint()
    }
    top = area.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scrollTop
    reveal()
    // An on-screen keyboard has opened, for example.
    if (height < seen && area.matches(':focus')) follow()
  })
  resized.observe(scroller)
  // Editors above this one, which grow with their text.
  for (const el of scroller.children) resized.observe(el)
  // Its size changes with the user's text size and spacing.
  resized.observe(gutter)

  /** Where a character is on screen. Reads layout, so not for every key press. */
  const rectAt = (offset: number): DOMRect | null => {
    const index = starts.findLastIndex((start) => start <= offset)
    const line = lines.children[index - first]
    if (!line) return null
    let rest = offset - starts[index]
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      if (rest < node.length) {
        const range = new Range()
        range.setStart(node, rest)
        range.setEnd(node, rest + 1)
        return range.getBoundingClientRect()
      }
      rest -= node.length
    }
    return null
  }

  // There is more to mark now: options, and the names of colors.
  addEventListener('repaint', paint, { signal })
  signal?.addEventListener('abort', () => resized.disconnect())
  history.add(area, language, onMove)
  addKeys(area, language, tip)
  // Not before the first second is over: a page may open with the focus in here.
  const later = (load: () => void) => setTimeout(load, 1000 - performance.now())
  // On the scroller: the arrow keys lead to editors that never had the focus.
  scroller.addEventListener('focusin', () => later(async () => {
    const { addArrows } = await import('./complete')
    addArrows(area, scroller, rowOf, follow, most, replace, announce)
  }), { once: true })
  if (!prose) area.addEventListener('focus', () => later(async () => {
    const { addCompletion, type } = await import('./complete')
    typing.type = type
    if (signal?.aborted) return
    addCompletion(area, language, { replace, announce, rectAt, membersAt, textOf: history.textOf })
  }), { once: true })
  update()
  return area
}
