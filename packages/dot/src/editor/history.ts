// Undo and redo, one stack for all editors of a dot. Not the browser's own, because in
// Chrome that splits into single characters as soon as anything else on the page changes
// while typing, and the scripted edits that feed it take seconds on a few thousand lines.
// Only what every editor needs. What the app does with the steps is in app-history.ts.
import { most } from './most'
import { splice } from './splice'

/** `joined`: is one step with the edit before it, which may be in another editor. */
export type Edit = { field: string; at: number; del: string; ins: string; time: number; open: boolean; joined?: boolean | 1 }

const LIMIT = 10_000
export const PAUSE = 1000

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

type Stack = 'done' | 'undone'

export function historyKey(e: KeyboardEvent): 'undo' | 'redo' | undefined {
  if (e.altKey || !(e.ctrlKey || e.metaKey)) return
  const key = e.key.toLowerCase()
  if (key === 'z') return e.shiftKey ? 'redo' : 'undo'
  if (key === 'y' && e.ctrlKey) return 'redo'
}

export function createHistory() {
  /** For app-history.ts too. */
  const state = {
    areas: new Map<string, HTMLTextAreaElement>(),
    /** The texts after the last step. */
    known: new Map<string, string>(),
    done: [] as Edit[],
    undone: [] as Edit[],
    /** The editor that last had the focus. */
    last: undefined as string | undefined,
    /** Edits belong to the step before them. */
    joined: false,
    /** While all edits are one step: the text before that, and the step so far. */
    held: undefined as { text: string; of?: object; edit?: Edit } | undefined,
    /** While the editors show other texts, where nothing is a step: ends that. */
    leave: undefined as (() => void) | undefined,
    /** Hears of every new step, and of undo and redo. */
    changed: () => {},
  }
  const { areas, known } = state

  /** Returns what changed, and in which field. */
  const move = (from: Stack, to: Stack, add: 'del' | 'ins', remove: 'del' | 'ins'): { field: string; added: string; removed: string } | undefined => {
    state.leave?.()
    state.held = undefined
    const edit = state[from].pop()
    if (!edit) return
    edit.open = false
    state[to].push(edit)
    const area = areas.get(edit.field)!
    splice(area, edit.at, edit.at + edit[remove].length, edit[add])
    known.set(edit.field, area.value)
    area.dispatchEvent(new InputEvent('input'))
    // Go where the change is, but never pull the focus off a button.
    if ([...areas.values()].some((a) => a !== area && a.matches(':focus'))) area.focus()
    if ((add === 'del' ? edit : state[from].at(-1))?.joined) move(from, to, add, remove)
    state.changed()
    return { field: edit.field, added: edit[add], removed: edit[remove] }
  }
  const undo = () => move('done', 'undone', 'del', 'ins')
  const redo = () => move('undone', 'done', 'ins', 'del')

  return {
    state,
    /** The text of an editor of this dot, or nothing. */
    textOf: (field: string) => areas.get(field)?.value ?? '',
    undo,
    redo,
    add(area: HTMLTextAreaElement, field: string, onMove: (action: 'undo' | 'redo') => void = (action) => (action === 'undo' ? undo() : redo())) {
      areas.set(field, area)
      known.set(field, area.value)
      area.addEventListener('focus', () => (state.last = field))
      let composing = false

      const record = () => {
        const text = area.value
        if (state.leave || composing || text === known.get(field)) return
        const { done, held, joined } = state
        const before = held?.text ?? known.get(field)!
        if (held?.edit) done.pop()
        const shortest = Math.min(text.length, before.length)
        const start = most(shortest, (n) => text.slice(0, n) === before.slice(0, n))
        const end = most(shortest - start, (n) => text.slice(text.length - n) === before.slice(before.length - n))
        const del = before.slice(start, before.length - end)
        const ins = text.slice(start, text.length - end)
        // A paste stays a step of its own; only single key presses join up.
        const edit = { field, at: start, del, ins, time: Date.now(), open: del.length + ins.length === 1, joined }
        if (held) held.edit = text === before ? undefined : edit
        if (held ? held.edit : !merge(done.at(-1), edit)) done.push(edit)
        if (done.length > LIMIT) done.shift()
        state.undone = []
        known.set(field, text)
        state.changed()
      }

      area.addEventListener('input', record)
      // An input method's intermediate states are not worth undoing to.
      area.addEventListener('compositionstart', () => (composing = true))
      area.addEventListener('compositionend', () => {
        composing = false
        record()
      })
      area.addEventListener('keydown', (e) => {
        const action = historyKey(e)
        if (!action) return
        onMove(action)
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
  }
}
export type History = ReturnType<typeof createHistory>
