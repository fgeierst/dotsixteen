// What the app does with the steps, besides undo and redo: it counts, saves and replays them, and makes one of several edits.
// Apart from history.ts, so that a <dot-sixteen> does not load it.
import { createHistory, PAUSE, type Edit } from './history'

/** Characters kept per stack when saved, and how many a step takes besides its text. */
const [SAVED_SIZE, STEP_SIZE] = [500_000, 24]

/** To tell whether saved steps still belong to the text. */
export const checksum = (all: string[]) => {
  // Without an empty README, as in what older versions have saved.
  const texts = all.filter((text, i) => text || i < 3)
  let sum = 0
  for (const text of [...texts, String(texts.map((t) => t.length))])
    for (let i = 0; i < text.length; i++) sum = (Math.imul(sum, 31) + text.charCodeAt(i)) | 0
  return sum
}

export const newest = (edits: Edit[]) => {
  let size = 0
  const from = edits.findLastIndex((e) => (size += STEP_SIZE + e.del.length + e.ins.length) > SAVED_SIZE)
  return edits.slice(from + 1).map((e) => [e.field, e.at, e.del, e.ins, ...(e.joined ? [1] : [])])
}
export const parse = (saved: [string, number, string, string, 1?][]): Edit[] =>
  saved.map(([field, at, del, ins, joined]) => ({ field, at, del, ins, time: 0, open: false, joined }))

export function createAppHistory() {
  const history = createHistory()
  const { state } = history
  const { areas, known } = state
  const listeners: (() => void)[] = []
  const changed = (state.changed = () => listeners.forEach((l) => l()))
  /** What was held before, and when that ended. */
  let released: { held: typeof state.held; time: number } | undefined
  /** Where the cursors were before a replay. */
  let carets: Map<string, [number, number]> | undefined

  return {
    ...history,
    /** How many steps there are. */
    can: (action: 'undo' | 'redo') => (action === 'undo' ? state.done : state.undone).filter((e) => !e.joined).length,
    /**
     * All edits from here on are one step, until this is called without an editor. `of`: what is changed. If it is the
     * same again after a short pause, and nothing else has happened, the step goes on.
     */
    hold(area?: HTMLTextAreaElement, of?: object) {
      if (state.held) released = { held: state.held, time: Date.now() }
      const before = released?.held
      const again = of && before?.of === of && before.edit && before.edit === state.done.at(-1) && Date.now() - released!.time < PAUSE
      state.held = area && (again ? before : { text: area.value, of })
    },
    /** Edits from here on belong to the step before them, also in other editors, until this is called with `false`. */
    join: (on: boolean) => (state.joined = on),
    /** The steps up to now, those that redo would do, the next one first, and the texts. To look at only. */
    steps: () => ({ done: [...state.done], undone: state.undone.toReversed(), texts: Object.fromEntries(known) }),
    /** From here on the editors show a replay, and nothing in them is a step. `leave` has to call thaw(), and comes before an undo. */
    freeze(leave: () => void) {
      state.held = undefined
      state.leave = leave
      carets = new Map([...areas].map(([field, a]) => [field, [a.selectionStart, a.selectionEnd]]))
      for (const area of areas.values()) area.readOnly = true
    },
    /** Ends a replay where it is, if there is one. */
    settle: () => state.leave?.(),
    /** After a replay: goes to the state after so many edits. The next one must not be joined. */
    thaw(steps: number) {
      const { done, undone } = state
      const cursors = carets!
      carets = state.leave = undefined
      const stay = steps === done.length
      const go = (from: Edit[], to: Edit[], add: 'del' | 'ins', remove: 'del' | 'ins') => {
        const edit = from.pop()!
        to.push(edit)
        edit.open = false
        const text = known.get(edit.field)!
        known.set(edit.field, text.slice(0, edit.at) + edit[add] + text.slice(edit.at + edit[remove].length))
        cursors.set(edit.field, [edit.at + edit[add].length, edit.at + edit[add].length])
        state.last = edit.field
      }
      while (done.length > steps) go(done, undone, 'del', 'ins')
      while (done.length < steps && undone.length) go(undone, done, 'ins', 'del')
      for (const [field, area] of areas) {
        area.readOnly = false
        if (area.value !== known.get(field)) area.value = known.get(field)!
        area.setSelectionRange(...cursors.get(field)!)
        area.dispatchEvent(new InputEvent('input'))
      }
      if (!stay) changed()
    },
    /** Calls this now, and when `can` may have changed. */
    watch(listener: () => void) {
      listeners.push(listener)
      listener()
    },
    /** The steps, and where the cursor is. */
    save: () => JSON.stringify([checksum([...known.values()]), newest(state.done), newest(state.undone), state.last && [state.last, carets?.get(state.last)![0] ?? areas.get(state.last)!.selectionStart]]),
    /**
     * Takes saved steps back, unless the text is no longer the one they lead to.
     * Puts the cursor back too, and returns the field it is in. Older versions did not save that.
     */
    load(saved: string | null): string | undefined {
      if (!saved) return
      const [sum, before, after, cursor] = JSON.parse(saved)
      if (sum !== checksum([...known.values()])) return
      state.done = parse(before)
      state.undone = parse(after)
      changed()
      const area = areas.get(cursor?.[0])
      if (!area) return
      state.last = cursor[0]
      area.setSelectionRange(cursor[1], cursor[1])
      return state.last
    },
  }
}
export type AppHistory = ReturnType<typeof createAppHistory>
