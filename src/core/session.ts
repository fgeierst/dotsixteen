import { run, warmUp } from './background'
import type { Field, Pen } from './pen'
import { createPreview } from './preview'
import { savePen } from './store'

/** Reloading runs the pen's script again, so wait for a short pause. CSS needs no pause. */
const RENDER_DELAY = 150
const SAVE_DELAY = 300
/** Pens without loops skip the guard, and with it the wait for the worker. */
const HAS_LOOP = /\b(for|while)\b/

/** Everything that happens after an edit. The UI only reports edits and shows `onSaved`. */
export function createSession(initial: Pen, previewHost: HTMLElement, onSaved: (linkLength: number) => void, onLoopStopped: () => void) {
  const pen = { ...initial }
  const preview = createPreview(previewHost, onLoopStopped)
  let renderTimer = 0
  let saveTimer = 0
  let cssFrame = 0

  let renders = 0

  const render = async () => {
    renderTimer = 0
    const turn = ++renders
    const js = HAS_LOOP.test(pen.js) ? await run('guardLoops', pen.js).catch(() => pen.js) : pen.js
    if (turn === renders) preview.render({ ...pen, js })
  }
  const queueRender = () => {
    clearTimeout(renderTimer)
    renderTimer = window.setTimeout(render, RENDER_DELAY)
  }

  const save = async () => {
    clearTimeout(saveTimer)
    saveTimer = 0
    const length = await savePen(pen)
    if (!saveTimer) onSaved(length)
  }

  addEventListener('visibilitychange', () => {
    if (document.hidden && saveTimer) void save()
  })
  // Pasting another pen link into this tab only changes the hash.
  addEventListener('hashchange', () => location.reload())

  void render()
  setTimeout(warmUp, 500)

  return {
    save,
    /** Returns false if nothing changed. */
    edit(field: Field | 'title', value: string): boolean {
      if (pen[field] === value) return false
      pen[field] = value
      clearTimeout(saveTimer)
      saveTimer = window.setTimeout(save, SAVE_DELAY)
      if (field === 'css') {
        cssFrame ||= requestAnimationFrame(() => {
          cssFrame = 0
          if (!renderTimer && !preview.restyle(pen.css)) queueRender()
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

export const LOOP_STOPPED = 'Stopped a loop that ran too long'

export async function copyLink(session: Session): Promise<string> {
  await session.save()
  try {
    await navigator.clipboard.writeText(location.href)
    return 'Link copied'
  } catch {
    return 'Copy failed. Copy the address bar instead.'
  }
}
