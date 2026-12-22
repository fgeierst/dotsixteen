// Undo and redo. Not the browser's own, because in Chrome that splits into single
// characters as soon as anything else on the page changes while typing, and the
// scripted edits that feed it take seconds on a few thousand lines.
type Edit = { at: number; del: string; ins: string; time: number; open: boolean }

const LIMIT = 1000
const PAUSE = 1000

/** Extends the previous edit if both are one run of typing or deleting. */
function merge(last: Edit | undefined, next: Edit): boolean {
  if (!last?.open || next.time - last.time > PAUSE) return false
  if (next.ins.length === 1 && !next.del && next.at === last.at + last.ins.length && !last.del) {
    if (/\s$/.test(last.ins) && /\S/.test(next.ins)) return false // One undo step per word.
    last.ins += next.ins
  } else if (next.del.length === 1 && !next.ins && next.at + 1 === last.at && !last.ins) {
    last.del = next.del + last.del
    last.at = next.at
  } else return false
  last.time = next.time
  return true
}

export function addHistory(area: HTMLTextAreaElement) {
  let known = area.value
  let composing = false
  let done: Edit[] = []
  let undone: Edit[] = []

  const record = () => {
    const text = area.value
    if (composing || text === known) return
    const shortest = Math.min(text.length, known.length)
    let start = 0
    while (start < shortest && text[start] === known[start]) start++
    let end = 0
    while (end < shortest - start && text.at(-1 - end) === known.at(-1 - end)) end++
    const del = known.slice(start, known.length - end)
    const ins = text.slice(start, text.length - end)
    // A paste stays a step of its own; only single key presses join up.
    const edit = { at: start, del, ins, time: Date.now(), open: del.length + ins.length === 1 }
    if (!merge(done.at(-1), edit)) done.push(edit)
    if (done.length > LIMIT) done.shift()
    undone = []
    known = text
  }

  const move = (from: Edit[], to: Edit[], add: 'del' | 'ins', remove: 'del' | 'ins') => {
    const edit = from.pop()
    if (!edit) return
    edit.open = false
    to.push(edit)
    area.setRangeText(edit[add], edit.at, edit.at + edit[remove].length, 'end')
    known = area.value
    area.dispatchEvent(new InputEvent('input'))
  }
  const undo = () => move(done, undone, 'del', 'ins')
  const redo = () => move(undone, done, 'ins', 'del')

  area.addEventListener('input', record)
  // An input method's intermediate states are not worth undoing to.
  area.addEventListener('compositionstart', () => (composing = true))
  area.addEventListener('compositionend', () => {
    composing = false
    record()
  })
  area.addEventListener('keydown', (e) => {
    if (e.altKey || !(e.ctrlKey || e.metaKey)) return
    const key = e.key.toLowerCase()
    if (key === 'z') e.shiftKey ? redo() : undo()
    else if (key === 'y' && e.ctrlKey) redo()
    else return
    e.preventDefault()
  })
  // The context menu, and shaking an iPhone.
  area.addEventListener('beforeinput', (e) => {
    if (e.inputType === 'historyUndo') undo()
    else if (e.inputType === 'historyRedo') redo()
    else return
    e.preventDefault()
  })
}
