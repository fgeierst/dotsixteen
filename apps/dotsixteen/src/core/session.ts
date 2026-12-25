import type { History } from '@dotsixteen/dot/editor/history'
import { FIELDS, type Field, type Dot } from '@dotsixteen/dot/dot'
import { createMirror } from './mirror'
import { createRunner } from '@dotsixteen/dot/runner'
import { isSignedIn, loadUndo, openDot, rememberDot, saveUndo } from './dots'
import { currentDot, forkDot, isPublishedLink, packDot, saveDot } from './store'

const SAVE_DELAY = 300

/** In bytes. More would not fit in a link, and could freeze the page. */
const MAX_FILE = 10_000_000

const TOO_LARGE = 'Not saved: this dot is too large for a link'

/** Counts up the last number in it, however long, and keeps its zeros in front. Without one, this is the second. */
const nextTitle = (title: string) =>
  /\d/.test(title) ? title.replace(/\d+(?=\D*$)/, (n) => String(BigInt(n) + 1n).padStart(n.length, '0')) : `${title.trimEnd() || 'Untitled'} 2`

/** Beyond this, some chat apps and mail clients cut links off. */
const LONG_LINK = 8000

/** What to say about a dot. Nothing, most of the time: a save that works is not news. `saved`: the link has the last edit. */
export type Status = { text: string; problem?: boolean; saved?: boolean; size?: string }

/**
 * What happens after an edit: runner.ts shows it, and this saves it. The UI only reports edits and shows what comes back.
 * `foreign`: the dot came with a link, and this browser does not have it yet.
 */
export function createSession(initial: Dot, foreign: boolean, previewHost: HTMLElement, steps: History, onStatus: (status: Status) => void) {
  const dot = { ...initial }
  const mirror = createMirror(currentDot())
  let saveTimer = 0
  // Counted, because edits and leaving can both happen while a save is under way.
  let edits = 0
  let savedEdits = 0
  let linkLength = location.hash.length
  /** The last save failed. That stays until saving works again. */
  let tooLarge = false
  /** What is shown is another problem. That stays until the next edit. */
  let problem = false

  /** Says what there is to say. */
  const refresh = (saved = false) => {
    problem = false
    const origin = foreign && (edits ? 'Your copy' : 'From a link')
    // With an account, a short link is what gets copied.
    const length = linkLength > LONG_LINK && !isSignedIn() && `${(linkLength / 1000).toFixed(1)} kB link, some apps may cut it off`
    onStatus({ text: [origin, length].filter(Boolean).join(' · '), saved, size: linkLength ? `${(linkLength / 1000).toFixed(1)} kB` : '' })
  }
  /** `spoken` is empty for what is shown again, but no news. */
  const report = (text: string, spoken = text, priority: 'normal' | 'high' = 'normal') => {
    problem = true
    onStatus({ text, problem: true })
    if (spoken) document.ariaNotify(spoken, { priority })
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
  const runner = createRunner(previewHost, dot, { onRender: mirror.render, onUpdate: mirror.update })

  /** Returns false if nothing changed. */
  const edit = (field: Field | 'title', value: string): boolean => {
    if (field !== 'title' && runner.replaying()) {
      runner.show(field, value)
      return false
    }
    if (dot[field] === value) return false
    dot[field] = value
    edits++
    if (!tooLarge) refresh()
    clearTimeout(saveTimer)
    saveTimer = window.setTimeout(save, SAVE_DELAY, true)
    runner.edited(field)
    if (field === 'title') mirror.title(value)
    return true
  }

  return {
    dot: dot as Readonly<Dot>,
    cursor,
    report,
    live: runner.live,
    /** Takes back what report() said. */
    refresh: () => refresh(),
    /**
     * Also puts the dot into the recent ones. Not one that is as it was opened, if its link is short, or if that would
     * put someone else's dot into one's own account.
     */
    save: async () => (!edits && (isPublishedLink() || (foreign && isSignedIn()))) || save(),
    /** Whether there are edits that no save has reached. */
    unsaved: () => edits !== savedEdits,
    saveAll,
    edit,
    replaying: runner.replaying,
    startReplay: runner.startReplay,
    replayed: runner.replayed,
    endReplay: runner.endReplay,
    /** Goes on in a copy, and returns its title. The original keeps everything up to here. */
    async fork() {
      if (!(await saveAll()) || reloading) return
      saveUndo(currentDot(), steps.save())
      if (!forkDot()) return
      mirror.move(currentDot())
      foreign = false
      edit('title', nextTitle(dot.title))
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
        const { fromHtml } = await import('@dotsixteen/dot/file')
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

/** The link that was copied last. */
export let copiedLink = ''

/** `shorten` finds a shorter link, if there is one. */
export async function copyLink(session: Session, shorten?: () => Promise<string | undefined>): Promise<string | void> {
  let unsaved = false
  try {
    await copy(session.save().then(async (saved) => {
      unsaved = !saved
      if (unsaved) throw new Error('Not saved')
      return (copiedLink = (await shorten?.()) ?? location.href)
    }))
    return copiedLink.length > LONG_LINK ? 'Link copied. It is long: some apps may cut it off' : 'Link copied'
  } catch {
    if (!unsaved) session.report('Copy failed. Copy the address bar instead.')
  }
}

export async function copyMarkdown({ dot, report }: Session): Promise<string | void> {
  try {
    await copy(import('@dotsixteen/dot/file').then(({ toMarkdown }) => toMarkdown(dot)))
    return 'Copied as Markdown'
  } catch {
    report('Copy failed')
  }
}

export async function saveHtml({ dot, report }: Session): Promise<string | void> {
  try {
    const { toHtml, fileName } = await import('@dotsixteen/dot/file')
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
