import { warmUp } from '@dotsixteen/dot/background'
import type { AppHistory } from '@dotsixteen/dot/editor/app-history'
import { FIELDS, type Attachment, type Dot, type Field } from '@dotsixteen/dot/dot'
import { createMirror } from './mirror'
import { createRunner } from '@dotsixteen/dot/runner'
import { isPublicDot, loadUndo, openDot, rememberDot, saveUndo } from './dots'
import { currentDot, dropSteps, forkDot, isPublishedLink, packDot, saveDot } from './store'

const SAVE_DELAY = 300
/** How long a note stays. Long, for those who first have to find it with a screen magnifier. */
const NOTE = 8000

const TOO_LARGE = 'Not saved: this dot is too large for a link'

/** Counts up the last number in it, however long, and keeps its zeros in front. Without one, this is the second. */
const nextTitle = (title: string) =>
  /\d/.test(title) ? title.replace(/\d+(?=\D*$)/, (n) => String(BigInt(n) + 1n).padStart(n.length, '0')) : `${title.trimEnd() || 'Untitled'} 2`

/** Beyond this, some chat apps and mail clients cut links off. */
const LONG_LINK = 8000

/** What to say about a dot. Nothing, most of the time: a save that works is not news. `passing`: goes by itself. `saved`: the link has the last edit. */
export type Status = { text: string; problem?: boolean; passing?: boolean; saved?: boolean }

/**
 * What happens after an edit: runner.ts shows it, and this saves it. The UI only reports edits and shows what comes back.
 * `foreign`: the dot came with a link, and this browser does not have it yet.
 */
export function createSession(initial: Dot, foreign: boolean, previewHost: HTMLElement, steps: AppHistory, onStatus: (status: Status) => void) {
  const dot = { ...initial }
  const mirror = createMirror(currentDot())
  let saveTimer = 0
  // Counted, because edits and leaving can both happen while a save is under way.
  let edits = 0
  let savedEdits = 0
  let linkLength = location.hash.length
  /** The last save failed. That stays until saving works again. */
  let tooLarge = false
  /** What is shown is another problem, or a note. That stays until the next edit. */
  let kept = false
  let noteTimer = 0

  /** Says what there is to say. */
  const refresh = (saved = false) => {
    kept = false
    clearTimeout(noteTimer)
    const origin = foreign && (edits ? 'Your copy' : 'From a link')
    // Public dots use a short `#at=` link.
    const length = linkLength > LONG_LINK && !isPublicDot(currentDot()) && `${(linkLength / 1000).toFixed(1)} kB link, some apps may cut it off`
    onStatus({ text: [origin, length].filter(Boolean).join(' · '), saved })
  }
  /** `spoken` is empty for what is shown again, but no news. */
  const report = (text: string, spoken = text, priority: 'normal' | 'high' = 'normal') => {
    kept = true
    clearTimeout(noteTimer)
    onStatus({ text, problem: true })
    if (spoken) document.ariaNotify(spoken, { priority })
  }

  /** Says what was done, for a while. A problem that is still there is more important. */
  const note = (text: string) => {
    if (tooLarge) return
    kept = true
    clearTimeout(noteTimer)
    onStatus({ text, passing: true })
    noteTimer = window.setTimeout(refresh, NOTE)
  }

  const write = async (auto: boolean, force = false) => {
    const saving = edits
    try {
      const length = await saveDot({ ...dot }, force)
      savedEdits = saving
      // Not if there was an edit in the meantime: its own save will tell.
      if (saving === edits) {
        linkLength = length
        if (tooLarge) document.ariaNotify('Saved in the link again')
        if (tooLarge || !kept) refresh(true)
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
  /** Resolves with whether the link now holds the dot. `force`: also save an empty dot (e.g. when publishing to AT Protocol). */
  const save = (auto = false, force = false) => {
    clearTimeout(saveTimer)
    saveTimer = 0
    return (lastSave = lastSave.then(() => write(auto, force)))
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
  setTimeout(warmUp, 500)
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
    dropSteps()
    if (!tooLarge) refresh()
    clearTimeout(saveTimer)
    saveTimer = window.setTimeout(save, SAVE_DELAY, true)
    runner.edited(field)
    if (field === 'title') mirror.title(value)
    return true
  }

  /** Replaces the dot's attached files and schedules a save + re-render. */
  const setFiles = (files: Attachment[]) => {
    dot.files = files.length ? files : undefined
    edits++
    dropSteps()
    if (!tooLarge) refresh()
    clearTimeout(saveTimer)
    saveTimer = window.setTimeout(save, SAVE_DELAY, true)
    runner.edited('files')
    dispatchEvent(new Event('files'))
  }

  return {
    dot: dot as Readonly<Dot>,
    cursor,
    report,
    note,
    live: runner.live,
    /** Takes back what report() said. */
    refresh: () => refresh(),
    /**
     * Also puts the dot into the recent ones. Not one that is as it was opened, if its link is short.
     * `force`: also save an empty dot (when publishing to AT Protocol).
     */
    save: async (force = false) => (!force && !edits && isPublishedLink()) || save(false, force),
    /** Whether there are edits that no save has reached. */
    unsaved: () => edits !== savedEdits,
    saveAll,
    edit,
    setFiles,
    replaying: runner.replaying,
    startReplay: runner.startReplay,
    replayed: runner.replayed,
    endReplay: runner.endReplay,
    /** Goes on in a copy, and returns its title. The original keeps everything up to here; that the copy begins its own steps is up to the palette. */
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
    /** Opens a dot that this browser does not have yet. The one before stays in the recent dots, even if it was never edited. */
    async openNew(next: Dot) {
      const link = await packDot(next).catch(() => '')
      if (!link) return report('Not loaded: this file is too large for a link')
      if (FIELDS.some((f) => dot[f].trim()) && !(await save())) return
      if (!(await saveAll())) return
      const id = crypto.randomUUID()
      rememberDot(id, next.title, link)
      openDot(id, link)
    },
  }
}
export type Session = ReturnType<typeof createSession>

/** Safari only lets a page copy right when it is clicked. So it gets a promise of what is still being made. */
export const copy = (text: Promise<string>) => navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })])

let copied = ''
/** The link that was copied last. */
export const copiedLink = () => copied

/**
 * `better` finds a better link, if there is one. Returns what was done, to be announced.
 * Returns `''` when the dot is too long for a link (so `.more` can still offer Public / Save as HTML).
 * Returns `undefined` if copying itself failed: then the session has reported it.
 */
export async function copyLink(session: Session, better: () => Promise<string | void>): Promise<string | undefined> {
  let unsaved = false
  try {
    await copy(session.save().then(async (saved) => {
      unsaved = !saved
      if (unsaved) throw new Error('Not saved')
      return (copied = (await better()) || location.href)
    }))
    return copied.length > LONG_LINK ? 'Link copied! It is long: some apps may cut it off' : 'Link copied!'
  } catch {
    if (unsaved) return ''
    session.report('Not copied: copy the address bar instead')
  }
}
