// Undo and redo, one stack for all editors of a dot. Not the browser's own, because in
// Chrome that splits into single characters as soon as anything else on the page changes
// while typing, and the scripted edits that feed it take seconds on a few thousand lines.
// `joined`: is one step with the edit before it, which may be in another editor.
type Edit = { field: string; at: number; del: string; ins: string; time: number; open: boolean; joined?: boolean | 1 }

const LIMIT = 1000
const PAUSE = 1000
/** Characters kept per stack when saved. */
const SAVED_SIZE = 100_000

/** Extends the previous edit if both are one run of typing or deleting. */
function merge(last: Edit | undefined, next: Edit): boolean {
  if (!last?.open || last.field !== next.field || next.time - last.time > PAUSE) return false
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

/** To tell whether saved steps still belong to the text. */
const checksum = (all: string[]) => {
  // Without an empty README, as in what older versions have saved.
  const texts = all.filter((text, i) => text || i < 3)
  let sum = 0
  for (const text of [...texts, String(texts.map((t) => t.length))])
    for (let i = 0; i < text.length; i++) sum = (Math.imul(sum, 31) + text.charCodeAt(i)) | 0
  return sum
}

const newest = (edits: Edit[]) => {
  let size = 0
  const from = edits.findLastIndex((e) => (size += e.del.length + e.ins.length) > SAVED_SIZE)
  return edits.slice(from + 1).map((e) => [e.field, e.at, e.del, e.ins, ...(e.joined ? [1] : [])])
}
const parse = (saved: [string, number, string, string, 1?][]): Edit[] =>
  saved.map(([field, at, del, ins, joined]) => ({ field, at, del, ins, time: 0, open: false, joined }))

export function createHistory() {
  const areas = new Map<string, HTMLTextAreaElement>()
  const known = new Map<string, string>()
  let done: Edit[] = []
  let undone: Edit[] = []
  /** The editor that last had the focus. */
  let last: string | undefined
  const listeners: (() => void)[] = []
  const changed = () => listeners.forEach((l) => l())
  /** While a knob turns: the text before that, and the step it has made so far. */
  let held: { text: string; edit?: Edit } | undefined
  let joined = false

  /** Returns what changed, and in which field. */
  const move = (from: Edit[], to: Edit[], add: 'del' | 'ins', remove: 'del' | 'ins'): { field: string; added: string; removed: string } | undefined => {
    held = undefined
    const edit = from.pop()
    if (!edit) return
    edit.open = false
    to.push(edit)
    const area = areas.get(edit.field)!
    area.setRangeText(edit[add], edit.at, edit.at + edit[remove].length, 'end')
    known.set(edit.field, area.value)
    area.dispatchEvent(new InputEvent('input'))
    // Go where the change is, but never pull the focus off a button.
    if (document.activeElement !== area && [...areas.values()].includes(document.activeElement as HTMLTextAreaElement)) area.focus()
    if ((add === 'del' ? edit : from.at(-1))?.joined) move(from, to, add, remove)
    changed()
    return { field: edit.field, added: edit[add], removed: edit[remove] }
  }
  const undo = () => move(done, undone, 'del', 'ins')
  const redo = () => move(undone, done, 'ins', 'del')

  return {
    undo,
    redo,
    /** How many steps there are. */
    can: (action: 'undo' | 'redo') => (action === 'undo' ? done : undone).filter((e) => !e.joined).length,
    /** All edits from here on are one step, until this is called without an editor. */
    hold: (area?: HTMLTextAreaElement) => (held = area && { text: area.value }),
    /** Edits from here on belong to the step before them, also in other editors, until this is called with `false`. */
    join: (on: boolean) => (joined = on),
    /** Calls this now, and when `can` may have changed. */
    watch(listener: () => void) {
      listeners.push(listener)
      listener()
    },
    add(area: HTMLTextAreaElement, field: string, onMove: (action: 'undo' | 'redo') => void = (action) => (action === 'undo' ? undo() : redo())) {
      areas.set(field, area)
      known.set(field, area.value)
      area.addEventListener('focus', () => (last = field))
      let composing = false

      const record = () => {
        const text = area.value
        if (composing || text === known.get(field)) return
        const before = held?.text ?? known.get(field)!
        if (held?.edit) done.pop()
        const shortest = Math.min(text.length, before.length)
        let start = 0
        while (start < shortest && text[start] === before[start]) start++
        let end = 0
        while (end < shortest - start && text.at(-1 - end) === before.at(-1 - end)) end++
        const del = before.slice(start, before.length - end)
        const ins = text.slice(start, text.length - end)
        // A paste stays a step of its own; only single key presses join up.
        const edit = { field, at: start, del, ins, time: Date.now(), open: del.length + ins.length === 1, joined }
        if (held) held.edit = text === before ? undefined : edit
        if (held ? held.edit : !merge(done.at(-1), edit)) done.push(edit)
        if (done.length > LIMIT) done.shift()
        undone = []
        known.set(field, text)
        changed()
      }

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
        if (key === 'z') onMove(e.shiftKey ? 'redo' : 'undo')
        else if (key === 'y' && e.ctrlKey) onMove('redo')
        else return
        e.preventDefault()
      })
      // The context menu, and shaking an iPhone.
      area.addEventListener('beforeinput', (e) => {
        if (e.inputType === 'historyUndo') onMove('undo')
        else if (e.inputType === 'historyRedo') onMove('redo')
        else return
        e.preventDefault()
      })
    },
    /** The steps, and where the cursor is. */
    save: () => JSON.stringify([checksum([...known.values()]), newest(done), newest(undone), last && [last, areas.get(last)!.selectionStart]]),
    /**
     * Takes saved steps back, unless the text is no longer the one they lead to.
     * Puts the cursor back too, and returns the field it is in. Older versions did not save that.
     */
    load(saved: string | null): string | undefined {
      if (!saved) return
      const [sum, before, after, cursor] = JSON.parse(saved)
      if (sum !== checksum([...known.values()])) return
      done = parse(before)
      undone = parse(after)
      changed()
      const area = areas.get(cursor?.[0])
      if (!area) return
      last = cursor[0]
      area.setSelectionRange(cursor[1], cursor[1])
      return last
    },
  }
}
export type History = ReturnType<typeof createHistory>
