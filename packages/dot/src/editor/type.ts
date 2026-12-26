const stop = (e: Event) => e.stopImmediatePropagation()

/**
 * Has the browser type `text` in place of [start, end), if that is faster, and says whether it did. setRangeText() makes
 * it lay out the whole text again, which in long code takes longer than all else that a key press does. If the browser
 * types, only the lines around it are laid out.
 */
export function type(area: HTMLTextAreaElement, start: number, end: number, text: string): boolean {
  const { value } = area
  const changed = text + value.slice(start, end)
  // It types where the focus is. Longer text, or more lines, take it longer to type than to set.
  if (!area.matches(':focus') || area.readOnly || !changed || changed.length >= 200 || changed.split('\n').length > 4) return false
  // The caret is not where it will be, so nobody may hear of this yet.
  const events = ['beforeinput', 'input']
  events.forEach((name) => addEventListener(name, stop, true))
  area.setSelectionRange(start, end)
  document.execCommand(text ? 'insertText' : 'delete', false, text)
  events.forEach((name) => removeEventListener(name, stop, true))
  // Browsers have their own ideas, such as that an emoji is only deleted whole.
  const typed = area.value === value.slice(0, start) + text + value.slice(end)
  if (typed) area.setSelectionRange(start + text.length, start + text.length)
  else area.value = value
  return typed
}
