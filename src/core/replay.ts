// Replays the steps of a dot: types them again, in the code and in the result, while the time knob turns by itself.
// It only shows. The steps and the dot stay as they are, so nothing can get lost, and a saved link is never an old one.
// Turning the knob ends it at the step that it shows, and then that is an undo like any other.
import type { App } from './commands'
import type { Field } from './dot'
import type { Dial } from './knob'

/** Milliseconds: for a letter, for a whole step at most, after a step, and for everything. */
const [LETTER, TYPING, REST, TOTAL] = [30, 600, 250, 60_000]
/** Longer text was pasted, or came from a file. It appears at once. */
const PASTE = 60
/** Sped up more than this, steps appear at once. */
const FAST = 2
/** After a break, as when the browser was busy, it goes on from where it was. */
const MAX_FRAME = 100

const PAUSE = 'M0 1h4v13H0zM8 1h4v13H8z'

let play = () => {}
let end = () => {}
let can = () => false
/** For the search. */
export const [playReplay, endReplay, canReplay] = [() => play(), () => end(), () => can()]

export function addReplay({ history, session, layout, tell, transition, FIELDS, PLAY }: App, dial: Dial) {
  const key = document.querySelector<HTMLButtonElement>('.play')!
  const code = document.querySelector<HTMLElement>('.code-sheet')!
  const areas = Object.fromEntries(FIELDS.map((f) => [f, code.querySelector<HTMLTextAreaElement>(`#${f} textarea`)!])) as Record<Field, HTMLTextAreaElement>

  type Steps = ReturnType<typeof history.steps>['done']
  let run: {
    steps: Steps
    /** The texts after `at` whole steps. */
    texts: Record<string, string>
    at: number
    /** How long the next step has been going on, and how much of it shows. */
    time: number
    letters: number
    speed: number
    before: { steps: number; scroll: number }
    /** Until the code is scrolled by hand. */
    following: boolean
    frame: number
    paused: boolean
    last: number
  } | undefined

  const typing = ({ ins }: Steps[number]) => (ins.length > PASTE ? 0 : Math.min(TYPING, ins.length * LETTER))
  const count = () => history.can('undo') + history.can('redo')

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

  const tick = (now: number) => {
    const r = run!
    r.time += Math.min(MAX_FRAME, now - r.last) * r.speed
    r.last = now
    const whole = r.speed > FAST || matchMedia('(prefers-reduced-motion: reduce)').matches
    /** Where each text has changed. Several steps can fit in a frame. */
    const changed = new Map<string, number>()
    const from = r.at
    for (let step = r.steps[r.at]; step; step = r.steps[r.at]) {
      const needs = typing(step)
      if (r.time < needs) break
      r.texts[step.field] = partly(step, step.ins.length)
      changed.set(step.field, step.at + step.ins.length)
      r.time -= needs + REST
      r.letters = 0
      r.at++
    }
    for (const [field, caret] of changed) show(field, r.texts[field], caret)
    if (r.at !== from) {
      session.replayed()
      dial.spin(r.at - from)
      dial.show(r.at, r.steps.length)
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
    run!.paused = false
    run!.last = performance.now()
    run!.frame = requestAnimationFrame(tick)
    run!.following = true
    label('Pause')
  }
  const pause = () => {
    cancelAnimationFrame(run!.frame)
    run!.paused = true
    const [now, all] = [run!.at, run!.steps.length]
    dial.describe(now, all)
    label('Resume')
    tell(`Paused at step ${now} of ${all}`)
  }

  const start = () => {
    const { done, undone, texts } = history.steps()
    const steps = [...done, ...undone]
    if (!steps.length) return tell('Nothing to replay')
    const scroll = code.scrollTop
    // From where the knob is, or if that is the end, from the start.
    let at = done.length
    if (!undone.length) for (const { field, at: from, del, ins } of done.toReversed()) {
      texts[field] = texts[field].slice(0, from) + del + texts[field].slice(from + ins.length)
      at--
    }
    const time = steps.slice(at).reduce((sum, step) => sum + typing(step) + REST, 0)
    run = { steps, texts, at, time: -REST, letters: 0, speed: Math.max(1, time / TOTAL), before: { steps: done.length, scroll }, following: true, frame: 0, paused: false, last: 0 }
    label('Pause')
    // Out of the editor: that would keep an on-screen keyboard open, and Safari does not do it on a click.
    key.focus({ preventScroll: true })
    const mine = run
    session.startReplay()
    history.freeze(() => stop(run!.at))
    dial.show(at, steps.length)
    tell(`Replaying ${steps.length - at} ${steps.length - at === 1 ? 'step' : 'steps'}`)
    transition('replay', () => {
      if (run !== mine) return // It has ended before it began.
      for (const f of FIELDS) show(f, texts[f], 0)
      session.replayed()
      if (!mine.paused) go()
    })
  }

  /** Ends it, at the state after so many steps. */
  const stop = (at: number, said = '', scroll = code.scrollTop) => {
    const { frame, steps } = run!
    cancelAnimationFrame(frame)
    run = undefined
    session.endReplay()
    history.thaw(at)
    code.scrollTop = scroll
    dial.describe(at, steps.length)
    dial.show(at, steps.length, true)
    label('Replay')
    if (said) tell(said)
  }
  play = () => (!run ? start() : run.paused ? go() : pause())
  /** Back to how it was before. */
  end = () => run && stop(run.before.steps, 'Replay ended', run.before.scroll)
  can = () => count() > 0

  label('Replay')
  key.addEventListener('click', play)
  history.watch(() => (key.ariaDisabled = String(!count())))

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
