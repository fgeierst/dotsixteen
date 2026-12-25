// A code editor in three elements: a native <textarea> with invisible text, which
// gives us editing, IME, touch and screen reader support; below it the visible
// lines, highlighted; and their numbers. A keystroke rewrites the lines whose colors
// or text changed (mostly one), however long the document is.
import type { MembersAt } from './complete'
import { createHistory, type History } from './history'
import { addKeys, replace, type Language } from './keys'
import { createTokenizer, GROUPS } from './tokenize'
import './editor.css'

/** Lines rendered beyond each edge, so that scrolling does not outrun rendering. */
const OVERSCAN = 5
/** Lines kept between the caret and the edges after an edit of ours. A sticky heading fits in. */
const MARGIN = 3

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;' }
const escape = (s: string) => s.replace(/[&<]/g, (c) => ESCAPES[c])

/** `scroller` is what the lines scroll in. Several editors can share one. */
type Options = { scroller?: HTMLElement; language: Language; value: string; label: string; placeholder?: string; describedBy?: string; onInput: (value: string) => void; history?: History; onMove?: (action: 'undo' | 'redo') => void; membersAt?: MembersAt }

export function createEditor(host: HTMLElement, { scroller = host, language, value, label, placeholder = '', describedBy, onInput, history = createHistory(), onMove, membersAt }: Options) {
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
  const root = document.createElement('div')
  root.className = 'code'
  root.append(gutter, lines, area)
  host.append(root)

  const tokenize = createTokenizer(language)
  let text = ''
  let starts: number[] = []
  let painted: string[] = []
  let paintedNumbers = ''
  let first = 0
  let last = -1
  // Read outside of typing, so that a keystroke never forces a layout.
  let scrollTop = 0
  let scrollLeft = 0
  let height = 600
  let lineHeight = 23
  /** Where the first line is in what scrolls. */
  let top = 0

  /** The lines in view, and some beyond. The same number twice if there are none. */
  const window = (beyond = 0) => [scrollTop - beyond * lineHeight, scrollTop + height + (beyond + 1) * lineHeight]
    .map((y) => Math.max(0, Math.min(starts.length, Math.floor((y - top) / lineHeight))))

  const paint = () => {
    ;[first, last] = window(OVERSCAN)
    const from = starts[first] ?? text.length
    const to = last < starts.length ? starts[last] : text.length
    // The color of each visible character. Nested tokens come after their parent and win.
    const colors = new Uint8Array(to - from)
    for (const [start, end, group] of tokenize(text, from, to)) {
      if (end > from) colors.fill(GROUPS.indexOf(group) + 1, Math.max(0, start - from), end - from)
    }

    const next: string[] = []
    for (let i = first; i < last; i++) {
      const end = i + 1 < starts.length ? starts[i + 1] - 1 : text.length
      let html = ''
      for (let at = starts[i]; at < end; ) {
        const color = colors[at - from]
        let stop = at + 1
        while (stop < end && colors[stop - from] === color) stop++
        const piece = escape(text.slice(at, stop))
        html += color ? `<b class=${GROUPS[color - 1]}>${piece}</b>` : piece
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

    let numbers = ''
    for (let i = first + 1; i <= last; i++) numbers += i + '\n'
    if (numbers !== paintedNumbers) {
      gutter.textContent = paintedNumbers = numbers
      root.style.setProperty('--digits', String(String(starts.length).length))
      // Not on the root: the browser would lay out the whole text again.
      for (const el of [gutter, lines]) el.style.top = `${first}lh`
    }
  }

  const update = () => {
    const before = starts.length
    text = area.value
    starts = [0]
    for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1)
    // Its height is set, not measured, so that a key press never lays out what is around it.
    if (starts.length !== before) root.style.setProperty('--lines', String(starts.length))
    paint()
  }

  /** Paints again only when the rendered lines no longer cover the view. */
  const reveal = () => {
    const [from, to] = window()
    if (from < first || to > last) paint()
  }

  /** Brings the caret into view. The browser only does that after its own edits. */
  const follow = () => {
    const caret = area.selectionEnd
    const line = starts.findLastIndex((start) => start <= caret)
    const y = top + line * lineHeight
    const to = Math.max(0, Math.min(scrollTop, y - MARGIN * lineHeight), y + MARGIN * lineHeight - height)
    if (to !== scrollTop) scroller.scrollTop = to
    // Back to the start of a line after a long one: characters are about 0.4 lines wide.
    if (scrollLeft && (caret - starts[line]) * lineHeight * 0.3 < scrollLeft) root.scrollLeft = 0
  }

  area.addEventListener('input', (e) => {
    update()
    onInput(text)
    if (!e.isTrusted) follow()
  })
  scroller.addEventListener('scroll', () => {
    scrollTop = scroller.scrollTop
    reveal()
  }, { passive: true })
  root.addEventListener('scroll', () => (scrollLeft = root.scrollLeft), { passive: true })
  const resized = new ResizeObserver(() => {
    const seen = height
    height = scroller.clientHeight
    if (!height) return // Not shown now.
    scrollTop = scroller.scrollTop
    lineHeight = parseFloat(getComputedStyle(area).lineHeight) || lineHeight
    top = area.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scrollTop
    reveal()
    // An on-screen keyboard has opened, for example.
    if (height < seen && document.activeElement === area) follow()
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

  history.add(area, language, onMove)
  addKeys(area, language)
  if (!prose) area.addEventListener('focus', () => {
    // Not before the first second is over: a page may open with the focus in here.
    setTimeout(async () => {
      const { addCompletion } = await import('./complete')
      addCompletion(area, language, replace, rectAt, membersAt)
    }, Math.max(0, 1000 - performance.now()))
  }, { once: true })
  update()
  return area
}
