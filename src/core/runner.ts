// Decides what an edit does to the result: patch the running page, or run the dot again, and when.
// It knows nothing about where dots are kept, see session.ts for that.
import { run, warmUp } from './background'
import type { Dot, Field } from './dot'
import { canParse, isModule, mayBeModule, parses } from './module'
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
/** Dots without loops skip the guard, and with it the wait for the worker. */
const HAS_LOOP = /\b(for|while)\b/

export type RunnerOptions = PreviewOptions & {
  /** What runs now, with the loop guard in it. */
  onRender?: (dot: Dot) => void
  /** What was patched into the running page. */
  onUpdate?: (css: string, html?: string) => void
}

/** `dot` is read whenever it is needed. Change it, and then say what has changed with `edited`. */
export function createRunner(host: HTMLElement, dot: Readonly<Dot>, { onRender, onUpdate, ...options }: RunnerOptions = {}) {
  const preview = createPreview(host, () => queueRender(), options)
  const { signal } = options
  let renderTimer = 0
  let updateFrame = 0
  let htmlEdited = false
  /** Whether the page shown has run scripts of its HTML. Taking them out does not undo what they did. */
  let scripted = false
  let renders = 0
  /** Runs that wait for the worker. */
  let starting = 0
  signal?.addEventListener('abort', () => {
    clearTimeout(renderTimer)
    cancelAnimationFrame(updateFrame)
    renders++
  })

  const render = async () => {
    renderTimer = 0
    const turn = ++renders
    starting++
    const written = dot.js
    const js = HAS_LOOP.test(written) ? await run('guardLoops', written).catch(() => written) : written
    const module = canParse() ? isModule(js) : mayBeModule(js) && !(await run('parsesScript', js).catch(() => true))
    starting--
    if (turn !== renders) return
    scripted = NEEDS_RUN.test(dot.html)
    preview.render({ ...dot, js }, dot.js, module)
    onRender?.({ ...dot, js })
  }
  const isGood = async (js: string) => {
    if (!canParse()) return run('parses', js).catch(() => true)
    return parses(js) || (isModule(js) && run('parsesModule', js).catch(() => false))
  }
  const queueRender = (delay = RENDER_DELAY) => {
    clearTimeout(renderTimer)
    preview.prepare()
    const timer = (renderTimer = window.setTimeout(async () => {
      const good = await isGood(dot.js)
      if (timer !== renderTimer || signal?.aborted) return // Edited in the meantime.
      if (good) void render()
      else renderTimer = window.setTimeout(render, BROKEN_DELAY)
    }, delay))
  }
  /** HTML and CSS edits go straight into the running page. Its script runs again after a pause. */
  const update = () => {
    updateFrame = 0
    const halfTyped = HALF_TYPED.test(dot.html)
    scripted ||= NEEDS_RUN.test(dot.html)
    const html = halfTyped ? undefined : dot.html
    const shown = preview.update(dot.css, html)
    onUpdate?.(dot.css, html)
    if (!shown || (htmlEdited && (halfTyped || dot.js.trim() || scripted))) queueRender()
    htmlEdited = false
  }

  void render()
  const warming = setTimeout(warmUp, 500)
  signal?.addEventListener('abort', () => clearTimeout(warming))

  return {
    live: preview.live,
    edited(field: Field) {
      if (field === 'js') queueRender(EFFECTS.test(dot.js) ? RENDER_DELAY : Math.min(RENDER_DELAY, Math.max(MIN_DELAY, 3 * preview.runTime())))
      else if (field !== 'md') {
        htmlEdited ||= field === 'html'
        updateFrame ||= requestAnimationFrame(update)
      }
    },
    /** Runs the body of an async function inside the dot, once all edits are in, and resolves with what it returns. The dot can fake that. */
    async check(code: string): Promise<unknown> {
      while (!signal?.aborted && (renderTimer || updateFrame || starting || preview.isLoading())) await new Promise((done) => setTimeout(done, 20))
      return preview.check(code)
    },
  }
}
export type Runner = ReturnType<typeof createRunner>
