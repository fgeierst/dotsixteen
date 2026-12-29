// A dot in its color before each color value in CSS, also in HTML. Loads with the knobs, a second after the start.
// It has no room of its own: the painted text would no longer be under the text that one types into.
import { element, style } from './element'
import css from './swatches.css?inline'

/** Without `light-dark()`: which of the two the dot shows depends on its own page. */
const FUNCTION = /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/gi
/** A longer one is not a color that someone has written. */
const LONGEST = 200

/** Where the bracket that opens before `from` is closed, on this line. */
function closing(text: string, from: number) {
  for (let i = from, open = 1; i < Math.min(text.length, from + LONGEST); i++) {
    if (text[i] === '(') open++
    else if (text[i] === ')' && !--open) return i + 1
  }
}

function mark(line: Element) {
  const text = line.textContent
  const found: { at: number; color: string }[] = []
  for (const { index, 0: { length } } of text.matchAll(FUNCTION)) {
    const color = text.slice(index, closing(text, index + length) ?? index)
    // What a variable holds is not known here.
    if (color && !/var\(/i.test(color) && CSS.supports('color', color)) found.push({ at: index, color })
  }
  let at = 0
  // All pieces are children of the line. Not in comments and texts.
  for (const node of [...line.childNodes]) {
    const end = at + node.textContent!.length
    const [isColor, isText] = node instanceof Element ? [node.matches('.color'), node.matches('.comment, .string')] : [false, false]
    const here = isColor ? [{ at, color: node.textContent! }] : isText ? [] : found.filter((f) => f.at >= at && f.at < end)
    // From the end, because a text is split at each.
    for (const { at: from, color } of here.reverse()) {
      const dot = element('i', { className: 'swatch' })
      dot.style.setProperty('--color', color)
      dot.toggleAttribute('data-tight', /\S/.test(text[from - 1] ?? ''))
      // Inside a piece, so that it goes along when the value is in the next row.
      if (node instanceof Element) node.prepend(dot)
      else {
        const rest = (node as Text).splitText(from - at)
        const piece = element('b')
        rest.replaceWith(piece)
        piece.append(dot, rest)
      }
    }
    at = end
  }
}

export function addSwatches() {
  style(css)
  for (const lines of document.querySelectorAll(':is(#html, #css) .code-lines')) {
    // The editor paints a line anew if it has changed. This follows before the browser shows it.
    const observer = new MutationObserver((changes) => {
      for (const line of new Set(changes.map(({ target }) => target as Element))) if (line !== lines && line.isConnected) mark(line)
      observer.takeRecords() // Its own.
    })
    observer.observe(lines, { childList: true, subtree: true })
    for (const line of lines.children) mark(line)
  }
}
