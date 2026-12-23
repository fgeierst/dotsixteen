import { run, warmUp } from './background'
import type { History } from '../editor/history'
import type { Field, Dot } from './dot'
import { createPreview } from './preview'
import { loadUndo, openDot, saveUndo } from './dots'
import { currentDot, saveDot } from './store'

/** Reloading runs the dot's script again, so wait for a short pause. CSS needs no pause. */
const RENDER_DELAY = 150
const SAVE_DELAY = 300
/** Dots without loops skip the guard, and with it the wait for the worker. */
const HAS_LOOP = /\b(for|while)\b/

const TOO_LARGE = 'Not saved: this dot is too large for a link'

/** Everything that happens after an edit. The UI only reports edits and shows what comes back. */
export function createSession(initial: Dot, previewHost: HTMLElement, steps: History, onSaved: (linkLength: number) => void, onProblem: (message: string) => void) {
  const dot = { ...initial }
  const preview = createPreview(previewHost, () => onProblem('Stopped a loop that ran too long'))
  let renderTimer = 0
  let saveTimer = 0
  let cssFrame = 0
  // Counted, because edits and leaving can both happen while a save is under way.
  let edits = 0
  let savedEdits = 0

  let renders = 0

  const render = async () => {
    renderTimer = 0
    const turn = ++renders
    const js = HAS_LOOP.test(dot.js) ? await run('guardLoops', dot.js).catch(() => dot.js) : dot.js
    if (turn === renders) preview.render({ ...dot, js })
  }
  const queueRender = () => {
    clearTimeout(renderTimer)
    renderTimer = window.setTimeout(render, RENDER_DELAY)
  }

  /** Resolves with whether the link now holds the dot. */
  const save = async () => {
    clearTimeout(saveTimer)
    saveTimer = 0
    const saving = edits
    try {
      const length = await saveDot(dot)
      savedEdits = saving
      if (!saveTimer) onSaved(length)
      return true
    } catch {
      onProblem(TOO_LARGE)
      return false
    }
  }

  addEventListener('visibilitychange', () => {
    if (document.hidden && saveTimer) void save()
    if (document.hidden) saveUndo(currentDot(), steps.save())
  })
  // Not on every save: it can be large. Leaving the page is when it is needed.
  addEventListener('pagehide', () => saveUndo(currentDot(), steps.save()))
  steps.load(loadUndo(currentDot()))
  // Pasting another dot link into this tab only changes the hash.
  addEventListener('hashchange', () => location.reload())

  void render()
  setTimeout(warmUp, 500)

  return {
    save,
    /** Switches to a recent dot, but never drops edits that could not be saved. */
    async open(id: string) {
      if (id !== currentDot() && (edits === savedEdits || (await save()))) openDot(id)
    },
    /** For links that leave this dot: saves the last edits first. */
    async leave(e: MouseEvent) {
      if (edits === savedEdits || e.ctrlKey || e.metaKey || e.shiftKey) return
      e.preventDefault()
      const { href } = e.currentTarget as HTMLAnchorElement
      if (await save()) location.href = href
    },
    /** Returns false if nothing changed. */
    edit(field: Field | 'title', value: string): boolean {
      if (dot[field] === value) return false
      dot[field] = value
      edits++
      clearTimeout(saveTimer)
      saveTimer = window.setTimeout(save, SAVE_DELAY)
      if (field === 'css') {
        cssFrame ||= requestAnimationFrame(() => {
          cssFrame = 0
          if (!renderTimer && !preview.restyle(dot.css)) queueRender()
        })
      } else if (field !== 'title') queueRender()
      return true
    },
  }
}
export type Session = ReturnType<typeof createSession>

/** Only this text is replaced by `savedText`, so a warning stays until the next edit. */
export const SAVING = 'Saving…'

/** Beyond this, some chat apps and mail clients cut links off. */
const LONG_LINK = 8000

export const savedText = (linkLength: number) =>
  `Saved in link · ${(linkLength / 1000).toFixed(1)} kB${linkLength > LONG_LINK ? ' (long: some apps may cut it off)' : ''}`

export async function copyLink(session: Session): Promise<string> {
  if (!(await session.save())) return TOO_LARGE
  try {
    await navigator.clipboard.writeText(location.href)
    return 'Link copied'
  } catch {
    return 'Copy failed. Copy the address bar instead.'
  }
}
