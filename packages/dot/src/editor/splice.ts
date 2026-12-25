/** How many characters are the same at the start, or at the end. By halves: letter by letter it shows, in long code. */
export function shared(a: string, b: string, atEnd = false) {
  let same = 0
  for (let step = 2 ** 30; step >= 1; step /= 2) {
    const next = same + step
    if (next > Math.min(a.length, b.length)) continue
    if (atEnd ? a.slice(a.length - next, a.length - same) === b.slice(b.length - next, b.length - same) : a.slice(same, next) === b.slice(same, next)) same = next
  }
  return same
}

/** Longer text, or more lines, take the browser longer to type than to set. */
const isShort = (text: string) => text.length <= 200 && text.split('\n').length <= 4

const stop = (e: Event) => e.stopImmediatePropagation()

/**
 * Replaces [start, end), and leaves the caret after it. As setRangeText() does, without an event. But that makes the
 * browser lay out the whole text again, which in long code takes longer than all else that a key press does. If the
 * browser types it instead, only the lines around it are laid out.
 */
export function splice(area: HTMLTextAreaElement, start: number, end: number, text: string) {
  const { value } = area
  // It types where the focus is.
  if (area.matches(':focus') && !area.readOnly && isShort(text + value.slice(start, end))) {
    // The caret is not where it will be, so nobody may hear of this yet.
    for (const type of ['beforeinput', 'input']) addEventListener(type, stop, true)
    area.setSelectionRange(start, end)
    // Without a selection, `delete` would take the character before it.
    if (text || start < end) document.execCommand(text ? 'insertText' : 'delete', false, text)
    for (const type of ['beforeinput', 'input']) removeEventListener(type, stop, true)
    // Browsers have their own ideas, such as that an emoji is only deleted whole.
    if (area.value === value.slice(0, start) + text + value.slice(end)) return area.setSelectionRange(start + text.length, start + text.length)
    area.value = value
  }
  area.setRangeText(text, start, end, 'end')
}
