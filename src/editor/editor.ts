// A code editor in three elements: a native <textarea> with invisible text, which
// gives us editing, IME, touch and screen reader support; below it the visible
// lines, highlighted; and their numbers. A keystroke rewrites the lines whose colors
// or text changed (mostly one), however long the document is.
import { createHistory, type History } from './history'
import { addKeys, replace, type Language } from './keys'
import { createTokenizer, GROUPS } from './tokenize'
import './editor.css'

/** Lines rendered beyond each edge, so that scrolling does not outrun rendering. */
const OVERSCAN = 10

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;' }
const escape = (s: string) => s.replace(/[&<]/g, (c) => ESCAPES[c])

type Options = { language: Language; value: string; label: string; describedBy?: string; onInput: (value: string) => void; history?: History; onMove?: (action: 'undo' | 'redo') => void }

export function createEditor(host: HTMLElement, { language, value, label, describedBy, onInput, history = createHistory(), onMove }: Options) {
  const area = document.createElement('textarea')
  area.value = value
  area.spellcheck = false
  area.autocapitalize = 'off'
  area.setAttribute('autocomplete', 'off')
  area.setAttribute('autocorrect', 'off')
  area.setAttribute('aria-label', label)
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
  let height = 600
  let lineHeight = 20

  const window = () => [
    Math.max(0, Math.floor(scrollTop / lineHeight) - OVERSCAN),
    Math.min(starts.length, Math.ceil((scrollTop + height) / lineHeight) + OVERSCAN),
  ]

  const paint = () => {
    ;[first, last] = window()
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
      root.style.setProperty('--first', String(first))
    }
  }

  const update = () => {
    text = area.value
    starts = [0]
    for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1)
    paint()
  }

  /** Paints again only when the rendered lines no longer cover the pane. */
  const reveal = () => {
    const top = Math.floor(scrollTop / lineHeight)
    const bottom = Math.min(starts.length, Math.ceil((scrollTop + height) / lineHeight))
    if (top < first || bottom > last) paint()
  }

  area.addEventListener('input', () => {
    update()
    onInput(text)
  })
  root.addEventListener('scroll', () => {
    scrollTop = root.scrollTop
    reveal()
  }, { passive: true })
  const resized = new ResizeObserver(() => {
    height = root.clientHeight
    lineHeight = parseFloat(getComputedStyle(area).lineHeight) || lineHeight
    reveal()
  })
  resized.observe(root)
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
  area.addEventListener('focus', async () => {
    const { addCompletion } = await import('./complete')
    addCompletion(area, language, replace, rectAt)
  }, { once: true })
  update()
  return area
}
