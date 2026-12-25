const stop = (e: Event) => e.stopImmediatePropagation()

/**
 * Replaces [start, end), and leaves the caret after it. As setRangeText() does, without an event. But that makes the
 * browser lay out the whole text again, which in long code takes longer than all else that a key press does. If the
 * browser types it instead, only the lines around it are laid out.
 */
export function splice(area: HTMLTextAreaElement, start: number, end: number, text: string) {
  const { value } = area
  const changed = text + value.slice(start, end)
  // It types where the focus is. Longer text, or more lines, take it longer to type than to set.
  if (area.matches(':focus') && !area.readOnly && changed && changed.length < 200 && changed.split('\n').length < 5) {
    // The caret is not where it will be, so nobody may hear of this yet.
    const events = ['beforeinput', 'input']
    events.forEach((type) => addEventListener(type, stop, true))
    area.setSelectionRange(start, end)
    document.execCommand(text ? 'insertText' : 'delete', false, text)
    events.forEach((type) => removeEventListener(type, stop, true))
    // Browsers have their own ideas, such as that an emoji is only deleted whole.
    if (area.value === value.slice(0, start) + text + value.slice(end)) return area.setSelectionRange(start + text.length, start + text.length)
    area.value = value
  }
  area.setRangeText(text, start, end, 'end')
}
