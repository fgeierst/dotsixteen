// Decides what an edit does to the result: patch the running page, or run the dot again, and when.
// It knows nothing about where dots are kept, see session.ts for that.
import type { Dot, Field } from './dot'
import { guardLoops } from './loops'
import { isModule, parses, parsesModule } from './module'
import { createPreview, type PreviewOptions } from './preview'

/** Running the dot's script again resets its state, so wait for a short pause. */
const RENDER_DELAY = 150
/** The shortest pause, for JS that ran quickly the last time. */
const MIN_DELAY = 50
/** Code that does not parse is half-typed. The last good result stays until this much later. */
const BROKEN_DELAY = 500
/** These act on the outside world, so they keep the full pause. */
const EFFECTS = /\b(alert|confirm|prompt|print|fetch|open)\b/
/** An unfinished tag swallows what follows. Not worth showing at once. */
const HALF_TYPED = /<[a-z!/][^<>]*(<|$)/i
/** HTML that needs a new page to work, or whose changes inside patching does not see. */
const NEEDS_RUN = /<(script|template)/i
const HAS_LOOP = /\b(for|while)\b/

/**
 * How long a replay waits between changes of the result, and between runs of its scripts. So there are at most four and
 * two in a second, and what it does cannot flash more than three times (WCAG 2.3.1): a flash is two changes.
 */
const [REPLAY_DELAY, REPLAY_RUN_DELAY] = [250, 500]

export type RunnerOptions = PreviewOptions & {
  /** What runs now, with the loop guard in it. */
  onRender?: (dot: Dot) => void
  /** What was patched into the running page. */
  onUpdate?: (css: string, html?: string) => void
}

/** `dot` is read whenever it is needed. Change it, and then say what has changed with `edited`. */
export function createRunner(host: HTMLElement, dot: Readonly<Dot>, { onRender, onUpdate, ...options }: RunnerOptions = {}) {
  /** What the editors and the result show. Another one than `dot` only in a replay. */
  let shown: Dot = dot
  /**
   * What a replay still has to do. `whole`: no step is half typed. `stale`: the result needs a new page, or its scripts to run.
   * `owed`: something acts on the outside world, and only runs at the end.
   */
  let replay: { whole: boolean; stale: boolean; reset: boolean; owed: boolean; changed: number; ran: number } | undefined
  let replayTimer = 0
  const preview = createPreview(host, () => (replay ? void (replay.stale = replay.reset = true) : queueRender()), options)
  const { signal } = options
  let renderTimer = 0
  let updateFrame = 0
  let htmlEdited = false
  /** Whether the page shown has run scripts of its HTML. Taking them out does not undo what they did. */
  let scripted = false
  /** The last module that the loop guard would break. Only `runs` can tell, because the browser takes a moment to parse a module. */
  let unguarded: string | undefined

  /** With the loop guard in it. Not if that breaks the code: the browser knows more of the language than loops.ts. */
  const guard = (js: string) => {
    if (!HAS_LOOP.test(js) || js === unguarded) return js
    const guarded = guardLoops(js)
    return parses(guarded) || !parses(js) ? guarded : js
  }

  /** `quiet`: what to show in place of code that acts on the outside world. */
  const render = (quiet?: Partial<Dot>) => {
    renderTimer = 0
    if (signal?.aborted) return
    const page = { ...shown, ...quiet }
    const js = guard(page.js)
    scripted = NEEDS_RUN.test(page.html)
    preview.render({ ...page, js }, page.js)
    onRender?.({ ...page, js })
  }
  /** Whether it is more than half-typed. */
  const runs = async (js: string) => {
    if (parses(js)) return true
    if (!isModule(js)) return false
    const [good, guarded] = await Promise.all([parsesModule(js), !HAS_LOOP.test(js) || parsesModule(guardLoops(js))])
    if (good && !guarded) unguarded = js
    return good
  }
  const queueRender = (delay = RENDER_DELAY) => {
    clearTimeout(renderTimer)
    preview.prepare()
    const timer = (renderTimer = window.setTimeout(async () => {
      const good = await runs(dot.js)
      if (timer !== renderTimer) return // Edited in the meantime.
      if (good) render()
      else renderTimer = window.setTimeout(render, BROKEN_DELAY)
    }, delay))
  }
  /** HTML and CSS edits go straight into the running page. Its script runs again after a pause. */
  const update = () => {
    updateFrame = 0
    const halfTyped = HALF_TYPED.test(shown.html)
    scripted ||= NEEDS_RUN.test(shown.html)
    const hasScript = shown.js.trim() || scripted
    // A library such as Vue fills in `{{ … }}`. Patched into the page, that would show as it is until the script has run again.
    const html = halfTyped || (hasScript && shown.html.includes('{{')) ? undefined : shown.html
    const updated = preview.update(shown.css, html)
    onUpdate?.(shown.css, html)
    if (replay) {
      if (!updated) replay.stale = replay.reset = true
      // The rest of the tag is about to come.
      if (halfTyped) return
      if (htmlEdited && hasScript) replay.stale = true
    } else if (!updated || (htmlEdited && (halfTyped || hasScript))) queueRender()
    htmlEdited = false
  }

  /** Shows a replay in the result, at its own pace. */
  const follow = async () => {
    replayTimer = 0
    if (!replay) return
    const now = performance.now()
    replay.changed = now
    update()
    if (!replay.stale || !replay.whole || HALF_TYPED.test(shown.html)) return
    if (now < replay.ran + REPLAY_RUN_DELAY) return queueFollow(replay.ran + REPLAY_RUN_DELAY)
    const { js } = shown
    // It may have gone on in the meantime. Then the next step brings it back here.
    if (!(await runs(js)) || !replay?.stale || !replay.whole || js !== shown.js || HALF_TYPED.test(shown.html)) return
    const inHtml = NEEDS_RUN.test(shown.html) && EFFECTS.test(shown.html)
    const acts = inHtml || EFFECTS.test(shown.js)
    replay.owed ||= acts
    if (!acts || replay.reset) {
      replay.ran = now
      render(acts ? { js: '', html: inHtml ? shown.html.replace(/<script[^]*?(<\/script>|$)/gi, '') : shown.html } : undefined)
    }
    replay.stale = replay.reset = false
  }
  const queueFollow = (at = replay!.changed + REPLAY_DELAY) => {
    clearTimeout(replayTimer)
    replayTimer = window.setTimeout(follow, Math.max(0, at - performance.now()))
  }

  render()
  // The first time nothing waits for the answer. In the rare case that the guard broke a module, it runs again without.
  const { js } = dot
  if (HAS_LOOP.test(js) && isModule(js)) void runs(js).then(() => { if (js === unguarded && js === dot.js && !replay && !renderTimer) queueRender(0) })

  return {
    live: preview.live,
    /** The title only counts when the dot runs again. */
    edited(field: Field | 'title' | 'files') {
      if (field === 'files') {
        shown.files = dot.files
        queueRender(0)
        return
      }
      shown[field] = dot[field]
      if (field === 'js') queueRender(EFFECTS.test(dot.js) ? RENDER_DELAY : Math.min(RENDER_DELAY, Math.max(MIN_DELAY, 3 * preview.runTime())))
      else if (field === 'html' || field === 'css') {
        htmlEdited ||= field === 'html'
        updateFrame ||= requestAnimationFrame(update)
      }
    },
    replaying: () => !!replay,
    /** From here on `show` changes what is seen, and `dot` stays. What acts on the outside world does not run. */
    startReplay() {
      clearTimeout(renderTimer)
      renderTimer = 0 // Not what is under way either.
      if (updateFrame) cancelAnimationFrame(updateFrame)
      updateFrame = 0
      shown = { ...dot }
      // Starts from a new page: what scripts have added is not in the HTML.
      replay = { whole: true, stale: true, reset: true, owed: false, changed: 0, ran: -Infinity }
      htmlEdited = true
      queueFollow()
    },
    /** Only in a replay. */
    show(field: Field, value: string) {
      if (shown[field] === value) return
      shown[field] = value
      if (field === 'html') htmlEdited = true
      if (field === 'js') replay!.stale = true
      replay!.whole = false
      queueFollow()
    },
    /** The edits up to here are a whole step. */
    replayed() {
      if (!replay) return
      replay.whole = true
      if (replay.stale) queueFollow()
    },
    /** Shows the dot again. Edits after this are real. */
    endReplay() {
      const { stale, owed } = replay!
      const { html, js } = shown
      replay = undefined
      shown = dot
      clearTimeout(replayTimer)
      htmlEdited ||= html !== dot.html
      if (stale || owed || js !== dot.js) queueRender()
      updateFrame ||= requestAnimationFrame(update)
    },
    /** Whether the last edit is still on its way into the page. */
    busy: () => !!(renderTimer || updateFrame) || preview.isLoading(),
  }
}
export type Runner = ReturnType<typeof createRunner>
