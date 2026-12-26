// Replays the steps of a dot: types them again, in the code and in the result, while the time knob turns by itself.
// It only shows. The steps and the dot stay as they are, so nothing can get lost, and a saved link is never an old one.
// Turning the knob ends it at the step that it shows, and then that is an undo like any other.
import type { App } from './commands'
import type { Field } from '@dotsixteen/dot/dot'
import type { Dial } from './knob'

/** Milliseconds: for a letter, for a whole step at most, after a step, and for everything. */
const [LETTER, TYPING, REST, TOTAL] = [30, 600, 250, 60_000]
/** Longer text was pasted, or came from a file. It appears at once. */
const PASTE = 60
/** Sped up more than this, steps appear at once. */
const FAST = 2
/** After a break, as when the browser was busy, it goes on from where it was. */
const MAX_FRAME = 100
/** How long the knob takes to get up to speed, and to come to rest. */
const EASE = 900

const PAUSE = 'M0 1h4v13H0zM8 1h4v13H8z'

let play = () => {}
let end = () => {}
let can = () => false
/** For the search. */
export const [playReplay, endReplay, canReplay] = [() => play(), () => end(), () => can()]

/** In characters, as in store.ts. */
const MAX_LINK = 1_000_000

/**
 * Whether the history goes along with links, and into the account. Not there: yes. `remove`: no, and it is still to be
 * taken out of the account, see sync.ts.
 */
export const sharesHistory = () => {
  try {
    return !localStorage.getItem('history')
  } catch {
    return true
  }
}
/** False if storage is blocked. */
export function shareHistory(on: boolean, hasAccount: boolean): boolean {
  try {
    if (on) localStorage.removeItem('history')
    else localStorage.setItem('history', hasAccount ? 'remove' : 'off')
  } catch {
    return false
  }
  dispatchEvent(new Event('dots')) // So that it syncs.
  return true
}

/** A link that also has the steps, see docs/STEPS.md. Nothing, if there are none of one's own: the address has those that came with it. */
export async function replayLink({ dotUrl, history, packDot, run, session }: App) {
  const steps = history.steps()
  if (!steps.done.length || !sharesHistory()) return
  // Not what was undone: nobody sees it in the replay.
  const [link, packed] = await Promise.all([packDot({ ...session.dot }), run('encodeSteps', { ...steps, undone: [] })])
  if (link.length + packed.length < MAX_LINK) return `${location.origin}${dotUrl('', link)}&steps=${packed}`
}

export function addReplay({ history, linkedSteps, run: work, session, layout, tell, transition, FIELDS, PLAY }: App, dial: Dial) {
  const key = document.querySelector<HTMLButtonElement>('.play')!
  const code = document.querySelector<HTMLElement>('.code-sheet')!
  const areas = Object.fromEntries(FIELDS.map((f) => [f, code.querySelector<HTMLTextAreaElement>(`#${f} textarea`)!])) as Record<Field, HTMLTextAreaElement>

  type Steps = ReturnType<typeof history.steps>['done']
  let run: {
    steps: Steps
    /** Which step each edit is. Some are several edits, as formatting is. */
    numbers: number[]
    /** The texts after `at` edits. */
    texts: Record<string, string>
    at: number
    /** How long the next step has been going on, and how much of it shows. */
    time: number
    letters: number
    speed: number
    /** Milliseconds until the end, before it is sped up. */
    left: number
    /** EASE, or less in a short replay. */
    ease: number
    before: { steps: number; scroll: number }
    /** Then it always ends as it was before. */
    borrowed: boolean
    /** Until the code is scrolled by hand. */
    following: boolean
    frame: number
    paused: boolean
    last: number
  } | undefined

  const typing = ({ ins, joined }: Steps[number]) => (joined || ins.length > PASTE ? 0 : Math.min(TYPING, ins.length * LETTER))
  /** Those that came with the link, until the first edit or if there are own ones. They are only shown: the knob has none of them. */
  let brought: Steps = []
  const borrowed = () => (linkedSteps() && !history.can('undo') && !history.can('redo') ? brought : [])
  const count = () => history.can('undo') + history.can('redo') + borrowed().length

  const label = (name: string) => {
    key.ariaLabel = key.title = name
    key.querySelector('path')!.setAttribute('d', name === 'Pause' ? PAUSE : PLAY)
    key.toggleAttribute('data-on', !!run)
  }

  /** Puts a text in its editor, with the cursor there. */
  const show = (field: string, text: string, caret: number) => {
    const area = areas[field as Field]
    if (area.value === text) return
    layout.reveal(field as Field)
    const scroll = run!.following ? 0 : code.scrollTop
    area.value = text
    area.setSelectionRange(caret, caret)
    area.dispatchEvent(new InputEvent('input'))
    if (!run!.following) code.scrollTop = scroll
  }
  /** The text with the first letters of a step. */
  const partly = ({ field, at, del, ins }: Steps[number], letters: number) => {
    const text = run!.texts[field]
    return text.slice(0, at) + ins.slice(0, letters) + text.slice(at + del.length)
  }

  const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches

  const tick = (now: number) => {
    const r = run!
    const passed = Math.min(MAX_FRAME, now - r.last) * r.speed
    r.time += passed
    r.left -= passed
    r.last = now
    const whole = r.speed > FAST || isStill()
    // So that it comes to rest with the last step.
    if (r.left <= r.ease * r.speed) dial.drive(0, r.ease)
    /** Where each text has changed. Several steps can fit in a frame. */
    const changed = new Map<string, number>()
    const from = r.at
    for (let step = r.steps[r.at]; step; step = r.steps[r.at]) {
      const needs = typing(step)
      if (r.time < needs) break
      r.texts[step.field] = partly(step, step.ins.length)
      changed.set(step.field, step.at + step.ins.length)
      r.letters = 0
      r.at++
      // All of a step at once: it must not stop within one.
      r.time -= needs + (r.steps[r.at]?.joined ? 0 : REST)
    }
    for (const [field, caret] of changed) show(field, r.texts[field], caret)
    if (r.at !== from) {
      session.replayed()
      if (isStill()) dial.spin(r.numbers[r.at] - r.numbers[from])
      dial.show(r.numbers[r.at], r.numbers.at(-1)!)
    }
    const step = r.steps[r.at]
    if (!step && r.time >= 0) return stop(r.at, 'Replay finished')
    // The rest after a step is time below zero.
    if (step && !whole && r.time > 0) {
      const letters = Math.ceil(step.ins.length * r.time / typing(step))
      if (letters !== r.letters) show(step.field, partly(step, (r.letters = letters)), step.at + letters)
    }
    r.frame = requestAnimationFrame(tick)
  }

  const go = () => {
    const { at, left, numbers, speed } = run!
    const time = left / speed
    run!.ease = Math.min(EASE, time / 2)
    if (!isStill()) dial.drive((numbers.at(-1)! - numbers[at]) / time, run!.ease)
    run!.paused = false
    run!.last = performance.now()
    run!.frame = requestAnimationFrame(tick)
    run!.following = true
    label('Pause')
  }
  const pause = () => {
    cancelAnimationFrame(run!.frame)
    dial.drive(0, EASE)
    run!.paused = true
    const [now, all] = [run!.numbers[run!.at], run!.numbers.at(-1)!]
    dial.describe(now, all)
    label('Resume')
    tell(`Paused at step ${now} of ${all}`)
  }

  const start = () => {
    const { undone, texts, ...own } = history.steps()
    const guest = borrowed()
    const done = guest.length ? guest : own.done
    const steps = [...done, ...undone]
    if (!steps.length) return tell('Nothing to replay')
    const scroll = code.scrollTop
    // From where the knob is, or if that is the end, from the start.
    let at = done.length
    if (!undone.length) for (const { field, at: from, del, ins } of done.toReversed()) {
      texts[field] = texts[field].slice(0, from) + del + texts[field].slice(from + ins.length)
      at--
    }
    const time = steps.slice(at).reduce((sum, step) => sum + (step.joined ? 0 : typing(step) + REST), 0)
    const numbers = [0]
    for (const { joined } of steps) numbers.push(numbers.at(-1)! + (joined ? 0 : 1))
    const all = numbers.at(-1)!
    run = { steps, numbers, texts, at, time: -REST, letters: 0, speed: Math.max(1, time / TOTAL), left: REST + time, ease: EASE, before: { steps: own.done.length, scroll }, borrowed: !!guest.length, following: true, frame: 0, paused: false, last: 0 }
    label('Pause')
    // Out of the editor: that would keep an on-screen keyboard open, and Safari does not do it on a click.
    key.focus({ preventScroll: true })
    const mine = run
    session.startReplay()
    history.freeze(() => stop(run!.at))
    dial.show(numbers[at], all)
    tell(`Replaying ${all - numbers[at]} ${all - numbers[at] === 1 ? 'step' : 'steps'}`)
    transition('replay', () => {
      if (run !== mine) return // It has ended before it began.
      for (const f of FIELDS) show(f, texts[f], 0)
      session.replayed()
      if (!mine.paused) go()
    })
  }

  /** Ends it, at the state after so many edits. */
  const stop = (at: number, said = '', scroll = code.scrollTop) => {
    const { before, borrowed, frame, numbers } = run!
    cancelAnimationFrame(frame)
    dial.drive(0, EASE)
    run = undefined
    session.endReplay()
    history.thaw(borrowed ? before.steps : at)
    code.scrollTop = scroll
    const [now, all] = [numbers[at], numbers.at(-1)!]
    if (borrowed) dial.describe(0, 0)
    else dial.describe(now, all)
    dial.show(now, all, true)
    label('Replay')
    if (said) tell(said)
  }
  play = () => (!run ? start() : run.paused ? go() : pause())
  /** Back to how it was before. */
  end = () => run && stop(run.before.steps, 'Replay ended', run.before.scroll)
  can = () => count() > 0

  label('Replay')
  key.addEventListener('click', play)
  const refresh = () => (key.ariaDisabled = String(!count()))
  history.watch(refresh)
  document.querySelector('.title')!.addEventListener('input', refresh)
  if (linkedSteps()) {
    const { title, ...texts } = session.dot
    // Damaged ones are none.
    work('decodeSteps', { steps: linkedSteps(), texts }).then(({ done }) => {
      brought = done
      refresh()
    }).catch(() => {})
  }

  // Capture: before the editor and the value knob, which would take a click for one on what the replay shows.
  addEventListener('mousedown', (e) => {
    if (!run || e.button || !(e.target as Element).closest?.('.code')) return
    end()
    e.stopImmediatePropagation()
  }, true)
  code.addEventListener('focusin', (e) => (e.target as Element).matches('textarea') && end())
  addEventListener('keydown', (e) => {
    if (!run || e.key !== 'Escape' || document.querySelector('dialog[open]')) return
    e.preventDefault()
    const mine = run
    cancelAnimationFrame(run.frame)
    transition('replay', () => run === mine && end())
  }, true)
  for (const type of ['wheel', 'touchmove']) code.addEventListener(type, () => run && (run.following = false), { passive: true })
  addEventListener('visibilitychange', () => document.hidden && run && !run.paused && pause())
}
