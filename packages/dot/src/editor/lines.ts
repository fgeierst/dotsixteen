// Keys for whole lines: Alt ↑ and ↓ move them, and Ctrl/⌘ X with nothing selected cuts one. Loaded with complete.ts,
// so like that it must not import code that the app itself uses.
import type { announce as Announce } from '../announce'
import type { replace as Replace } from './keys'

type Tools = { replace: typeof Replace; announce: typeof Announce }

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
  const start = lines.slice(0, up ? first - 1 : first).reduce((sum, line) => sum + line.length + 1, 0)
  const text = (up ? [...moved, other] : [other, ...moved]).join('\n')
  const by = (other.length + 1) * (up ? -1 : 1)
  // Selected up to the start of the line below, which may now be the end of the text.
  replace(area, start, start + text.length, text, a + by, Math.min(b + by, value.length))
  const [from, to] = [first, last].map((line) => line + (up ? 0 : 2))
  announce(from === to ? `Moved to line ${from}` : `Moved to lines ${from} to ${to}`)
}

/** The line that was cut last, from any editor: it goes back in as a line. */
let cut = ''

export function addLines(area: HTMLTextAreaElement, tools: Tools) {
  const { replace, announce } = tools
  /** The line that the browser is about to cut. */
  let cutting = ''
  area.addEventListener('keydown', (e) => {
    cutting = ''
    if (e.defaultPrevented || e.isComposing || e.shiftKey || area.readOnly) return
    const mod = e.ctrlKey || e.metaKey
    // Not on a value: the app has turned it by now, or listed its options.
    if (e.altKey && !mod && /^Arrow(Up|Down)$/.test(e.key)) {
      e.preventDefault()
      moveLines(area, e.key === 'ArrowUp', tools)
    } else if (mod && !e.altKey && e.key === 'x' && area.selectionStart === area.selectionEnd && area.value) {
      // Selected, so that the browser has something to cut. In the last line with the break before it.
      const { value, selectionStart: caret } = area
      const start = value.slice(0, caret).lastIndexOf('\n') + 1
      const end = value.indexOf('\n', caret)
      cutting = `${value.slice(start, end < 0 ? undefined : end)}\n`
      if (end < 0) area.setSelectionRange(Math.max(0, start - 1), value.length)
      else area.setSelectionRange(start, end + 1)
    }
  })
  area.addEventListener('cut', (e) => {
    if (!cutting || !e.clipboardData) return
    e.clipboardData.setData('text/plain', (cut = cutting))
    cutting = ''
    e.preventDefault()
    replace(area, area.selectionStart, area.selectionEnd, '')
    announce('Line cut')
  })
  // Above the line with the caret, which stays with its text.
  area.addEventListener('paste', (e) => {
    const { value, selectionStart: a, selectionEnd: b } = area
    if (!cut || a !== b || area.readOnly || e.clipboardData?.getData('text/plain').replace(/\r\n/g, '\n') !== cut) return
    e.preventDefault()
    const start = value.slice(0, a).lastIndexOf('\n') + 1
    replace(area, start, start, cut, a + cut.length)
  })
}
