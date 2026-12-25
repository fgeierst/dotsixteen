import { run, warmUp } from './background'
import type { History } from '../editor/history'
import { FIELDS, type Field, type Dot } from './dot'
import { createMirror } from './mirror'
import { isModule, parses } from './module'
import { createPreview } from './preview'
import { loadUndo, openDot, rememberDot, saveUndo } from './dots'
import { currentDot, forkDot, isPublishedLink, packDot, saveDot } from './store'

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

const SAVE_DELAY = 300
/** Dots without loops skip the guard, and with it the wait for the worker. */
const HAS_LOOP = /\b(for|while)\b/

/** In bytes. More would not fit in a link, and could freeze the page. */
const MAX_FILE = 10_000_000

/**
 * How long a replay waits between changes of the result, and between runs of its scripts. So there are at most four and
 * two in a second, and what it does cannot flash more than three times (WCAG 2.3.1): a flash is two changes.
 */
const [REPLAY_DELAY, REPLAY_RUN_DELAY] = [250, 500]

const TOO_LARGE = 'Not saved: this dot is too large for a link'

/** Beyond this, some chat apps and mail clients cut links off. */
const LONG_LINK = 8000

/** What to say about a dot. Nothing, most of the time: a save that works is not news. `saved`: the link has the last edit. */
export type Status = { text: string; problem?: boolean; saved?: boolean; size?: string }

/**
 * Everything that happens after an edit. The UI only reports edits and shows what comes back.
 * `foreign`: the dot came with a link, and this browser does not have it yet.
 */
export function createSession(initial: Dot, foreign: boolean, previewHost: HTMLElement, steps: History, onStatus: (status: Status) => void) {
  const dot = { ...initial }
  /** What the editors and the result show. Another one than `dot` only in a replay. */
  let shown = dot
  /**
   * What a replay still has to do. `whole`: no step is half typed. `stale`: the result needs a new page, or its scripts to run.
   * `owed`: something acts on the outside world, and only runs at the end.
   */
  let replay: { whole: boolean; stale: boolean; reset: boolean; owed: boolean; changed: number; ran: number } | undefined
  let replayTimer = 0
  const preview = createPreview(previewHost, () => (replay ? (replay.stale = replay.reset = true) : queueRender()))
  const mirror = createMirror(currentDot())
  let renderTimer = 0
  let saveTimer = 0
  let updateFrame = 0
  let htmlEdited = false
  /** Whether the page shown has run scripts of its HTML. Taking them out does not undo what they did. */
  let scripted = false
  // Counted, because edits and leaving can both happen while a save is under way.
  let edits = 0
  let savedEdits = 0
  let linkLength = location.hash.length
  /** The last save failed. That stays until saving works again. */
  let tooLarge = false
  /** What is shown is another problem. That stays until the next edit. */
  let problem = false

  let renders = 0

  /** Says what there is to say. */
  const refresh = (saved = false) => {
    problem = false
    const origin = foreign && (edits ? 'Your copy' : 'From a link')
    const length = linkLength > LONG_LINK && `${(linkLength / 1000).toFixed(1)} kB link, some apps may cut it off`
    onStatus({ text: [origin, length].filter(Boolean).join(' · '), saved, size: linkLength ? `${(linkLength / 1000).toFixed(1)} kB` : '' })
  }
  /** `spoken` is empty for what is shown again, but no news. */
  const report = (text: string, spoken = text, priority: 'normal' | 'high' = 'normal') => {
    problem = true
    onStatus({ text, problem: true })
    if (spoken) document.ariaNotify(spoken, { priority })
  }

  /** `quiet`: what to show in place of code that acts on the outside world. */
  const render = async (quiet?: Partial<Dot>) => {
    renderTimer = 0
    const turn = ++renders
    const code = quiet?.js ?? shown.js
    const js = HAS_LOOP.test(code) ? await run('guardLoops', code).catch(() => code) : code
    if (turn !== renders) return
    const page = { ...shown, ...quiet }
    scripted = NEEDS_RUN.test(page.html)
    preview.render({ ...page, js }, page.js)
    mirror.render({ ...page, js })
  }
  /** Whether it is more than half-typed. */
  const runs = async (js: string) => parses(js) || (isModule(js) && (await run('parsesModule', js).catch(() => {})))
  const queueRender = (delay = RENDER_DELAY) => {
    clearTimeout(renderTimer)
    preview.prepare()
    const timer = (renderTimer = window.setTimeout(async () => {
      const good = await runs(dot.js)
      if (timer !== renderTimer) return // Edited in the meantime.
      if (good) void render()
      else renderTimer = window.setTimeout(() => render(), BROKEN_DELAY)
    }, delay))
  }
  /** HTML and CSS edits go straight into the running page. Its script runs again after a pause. */
  const update = () => {
    updateFrame = 0
    const halfTyped = HALF_TYPED.test(shown.html)
    scripted ||= NEEDS_RUN.test(shown.html)
    const html = halfTyped ? undefined : shown.html
    const updated = preview.update(shown.css, html)
    mirror.update(shown.css, html)
    if (replay) {
      if (!updated) replay.stale = replay.reset = true
      // The rest of the tag is about to come.
      if (halfTyped) return
      if (htmlEdited && (shown.js.trim() || scripted)) replay.stale = true
    } else if (!updated || (htmlEdited && (halfTyped || shown.js.trim() || scripted))) queueRender()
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
      void render(acts ? { js: '', html: inHtml ? shown.html.replace(/<script[^]*?(<\/script>|$)/gi, '') : shown.html } : undefined)
    }
    replay.stale = replay.reset = false
  }
  const queueFollow = (at = replay!.changed + REPLAY_DELAY) => {
    clearTimeout(replayTimer)
    replayTimer = window.setTimeout(follow, Math.max(0, at - performance.now()))
  }

  const write = async (auto: boolean) => {
    const saving = edits
    try {
      const length = await saveDot({ ...dot })
      savedEdits = saving
      // Not if there was an edit in the meantime: its own save will tell.
      if (saving === edits) {
        linkLength = length
        if (tooLarge) document.ariaNotify('Saved in the link again')
        if (tooLarge || !problem) refresh(true)
        tooLarge = false
      }
      return true
    } catch {
      // Autosave says it once, not after every pause in typing. At once, because work may get lost.
      report(TOO_LARGE, auto && tooLarge ? '' : TOO_LARGE, 'high')
      tooLarge = true
      return false
    }
  }
  // One after the other: a small dot packs faster, and would be overwritten by the large one before it.
  let lastSave = Promise.resolve(true)
  /** Resolves with whether the link now holds the dot. */
  const save = (auto = false) => {
    clearTimeout(saveTimer)
    saveTimer = 0
    return (lastSave = lastSave.then(() => write(auto)))
  }
  /** Before leaving this dot. Again, if there was an edit during the save. False if it does not fit. */
  const saveAll = async () => {
    while (edits !== savedEdits) {
      const saving = edits
      if (!(await save()) && saving === edits) return false
    }
    return true
  }

  addEventListener('visibilitychange', () => {
    if (document.hidden && saveTimer) void save(true)
    if (document.hidden) saveUndo(currentDot(), steps.save())
  })
  // Not on every save: it can be large. Leaving the page is when it is needed.
  addEventListener('pagehide', () => saveUndo(currentDot(), steps.save()))
  /** Where the cursor was, if this browser knows. */
  const cursor = steps.load(loadUndo(currentDot())) as Field | undefined
  let reloading = false
  // Pasting another dot link into this tab, or Back, only changes the hash.
  addEventListener('hashchange', async () => {
    reloading = true
    await saveAll()
    location.reload()
  })

  refresh()
  void render()
  setTimeout(warmUp, 500)

  /** Returns false if nothing changed. */
  const edit = (field: Field | 'title', value: string): boolean => {
    if (replay && field !== 'title') {
      if (shown[field] === value) return false
      shown[field] = value
      if (field === 'html') htmlEdited = true
      if (field === 'js') replay.stale = true
      replay.whole = false
      queueFollow()
      return false
    }
    if (dot[field] === value) return false
    shown[field] = dot[field] = value
    edits++
    if (!tooLarge) refresh()
    clearTimeout(saveTimer)
    saveTimer = window.setTimeout(save, SAVE_DELAY, true)
    if (field === 'js') queueRender(EFFECTS.test(value) ? RENDER_DELAY : Math.min(RENDER_DELAY, Math.max(MIN_DELAY, 3 * preview.runTime())))
    else if (field === 'title') mirror.title(value)
    else if (field !== 'md') {
      htmlEdited ||= field === 'html'
      updateFrame ||= requestAnimationFrame(update)
    }
    return true
  }

  return {
    dot: dot as Readonly<Dot>,
    cursor,
    report,
    live: preview.live,
    /** Not needed for a published dot that is as it was opened: its link is good, and shorter. */
    save: async () => (!edits && isPublishedLink()) || save(),
    /** Puts the dot into the recent ones, edited or not. */
    keep: () => save(),
    edit,
    replaying: () => !!replay,
    /** From here on edits only show: nothing is saved, and what acts on the outside world does not run. */
    startReplay() {
      clearTimeout(renderTimer)
      renders++ // Not what is under way either.
      if (updateFrame) cancelAnimationFrame(updateFrame)
      updateFrame = 0
      shown = { ...dot }
      // Starts from a new page: what scripts have added is not in the HTML.
      replay = { whole: true, stale: true, reset: true, owed: false, changed: 0, ran: -Infinity }
      htmlEdited = true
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
    /** Goes on in a copy, and returns its title. The original keeps everything up to here. */
    async duplicate() {
      if (!(await saveAll()) || reloading) return
      saveUndo(currentDot(), steps.save())
      if (!forkDot()) return
      mirror.move(currentDot())
      foreign = false
      edit('title', dot.title.replace(/(?: \(copy(?: (\d+))?\))?$/, (copy, n) => (copy ? ` (copy ${Number(n ?? 1) + 1})` : ' (copy)')))
      await save()
      return dot.title
    },
    /** Switches to a recent dot, but never drops edits that could not be saved. */
    async open(id: string) {
      if (id !== currentDot() && (await saveAll())) openDot(id)
    },
    /** Opens an HTML file as a new dot. The one before stays in the recent dots, even if it was never edited. */
    async load(file: File) {
      if (!/\.html?$/i.test(file.name) && file.type !== 'text/html') return report('Not loaded: this is not an HTML file')
      let next: Dot | undefined
      try {
        const { fromHtml } = await import('./file')
        if (file.size < MAX_FILE) next = fromHtml(await file.text(), file.name)
      } catch {
        return report('Not loaded: the file could not be read')
      }
      const link = next && (await packDot(next).catch(() => ''))
      if (!next || !link) return report('Not loaded: this file is too large for a link')
      if (FIELDS.some((f) => dot[f].trim()) && !(await save())) return
      if (!(await saveAll())) return
      const id = crypto.randomUUID()
      rememberDot(id, next.title, link)
      openDot(id, link)
    },
    /** For links that leave this dot: saves the last edits first. */
    async leave(e: MouseEvent) {
      if (edits === savedEdits || e.ctrlKey || e.metaKey || e.shiftKey) return
      e.preventDefault()
      const { href } = e.currentTarget as HTMLAnchorElement
      if (await saveAll()) location.href = href
    },
  }
}
export type Session = ReturnType<typeof createSession>

// These return what was done, to be announced. Nothing, if it failed: then the session has reported it.

/** Safari only lets a page copy right when it is clicked. So it gets a promise of what is still being made. */
export const copy = (text: Promise<string>) => navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })])

export async function copyLink(session: Session): Promise<string | void> {
  let unsaved = false
  try {
    await copy(session.save().then((saved) => {
      unsaved = !saved
      if (unsaved) throw new Error('Not saved')
      return location.href
    }))
    return location.href.length > LONG_LINK ? 'Link copied. It is long: some apps may cut it off' : 'Link copied'
  } catch {
    if (!unsaved) session.report('Copy failed. Copy the address bar instead.')
  }
}

export async function copyMarkdown({ dot, report }: Session): Promise<string | void> {
  try {
    await copy(import('./file').then(({ toMarkdown }) => toMarkdown(dot)))
    return 'Copied as Markdown'
  } catch {
    report('Copy failed')
  }
}

export async function saveHtml({ dot, report }: Session): Promise<string | void> {
  try {
    const { toHtml, fileName } = await import('./file')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([toHtml(dot)], { type: 'text/html' }))
    a.download = fileName(dot.title)
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
    return `Saved as ${a.download}`
  } catch {
    report('Saving the file failed')
  }
}
