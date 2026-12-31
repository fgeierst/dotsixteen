// The editor page: connects the parts of the markup in index.html.
import { createEditor } from '@dotsixteen/dot/editor/editor'
import { createAppHistory } from '@dotsixteen/dot/editor/app-history'
import { run } from '@dotsixteen/dot/background'
import { FIELDS, LABELS, type Field, type Dot } from '@dotsixteen/dot/dot'
import { createCommands } from './core/commands'
import { isPublicDot } from './core/dots'
import { createLayout, type Place } from './core/layout'
import { createSession, type Session, type Status } from './core/session'
import { currentDot } from './core/store'
import { find, locOf, PLACEHOLDERS } from './core/ui'

/** Long code would take too long to read out. */
const inWords = (code: string, what: string) => {
  const lines = code.split('\n').length
  return code && `${lines > 1 ? `${lines} lines` : code.length > 60 ? `${code.length} characters` : code.trim() || 'space'} ${what}`
}

/** Not if it is the same: this follows every key press, and the browser would lay it out again. */
const write = (el: HTMLElement, text: string) => {
  if (el.textContent !== text) el.textContent = text
}

export function mount(dot: Dot, foreign: boolean, notice: string, signedIn?: string) {
  const history = createAppHistory()
  let session!: Session

  const title = find<HTMLInputElement>('.title')
  const showTitle = (name: string) => {
    title.value = name
    document.title = `${name || 'Untitled'} · dotsixteen`
    return name
  }
  find('.blank').textContent = 'Your page shows up here'
  const lamp = find('.public-lamp')
  let lampTimer = 0
  const setPublic = (on: boolean, animate = false) => {
    clearTimeout(lampTimer)
    lamp.removeAttribute('data-lamp')
    if (on) {
      lamp.hidden = false
      if (animate) (lamp.offsetWidth, (lamp.dataset.lamp = 'on'))
    } else if (animate && !lamp.hidden) {
      lamp.offsetWidth
      lamp.dataset.lamp = 'off'
      lampTimer = window.setTimeout(() => ((lamp.hidden = true), lamp.removeAttribute('data-lamp')), 420)
    } else lamp.hidden = true
  }
  const status = find('.status')
  const showStatus = ({ text, problem = false, passing = false }: Status) => {
    write(status, text)
    status.hidden = !text
    status.toggleAttribute('data-problem', problem)
    status.toggleAttribute('data-passing', passing)
    find('.loc').hidden = problem || passing // It needs the room.
  }
  /** What follows from the code: how much it is, and whether there is any. */
  const measure = () => {
    const loc = locOf(session.dot)
    write(find('.loc'), loc)
    find('.blank').hidden = !!loc
  }
  const edit = (field: Field | 'title', value: string) => {
    if (session?.edit(field, value)) measure()
  }
  // Only for what was asked for. Autosave stays silent: it would talk over typing.
  const tell = (message: string) => document.ariaNotify(message)

  const move = (action: 'undo' | 'redo') => {
    const fileEvent = new CustomEvent('file-undo', { detail: action, cancelable: true })
    if (!dispatchEvent(fileEvent)) return
    const step = history[action]()
    if (!step) return tell(`Nothing to ${action}`)
    // Names the language, because the change may be in another one, or behind the result.
    const done = `${action === 'undo' ? 'Undone' : 'Redone'} in ${LABELS[step.field as Field]}: ${[inWords(step.removed, 'removed'), inWords(step.added, 'added')].filter(Boolean).join(', ')}`
    tell(done)
    session.note(done)
  }

  // As index.html has guessed, unless the link is damaged. The logo stays beside the way to the code.
  find('#app').toggleAttribute('data-foreign', foreign)
  showTitle(dot.title)
  const layout = createLayout()
  for (const f of FIELDS)
    createEditor(find(`#${f} div`), {
      scroller: find('.code-sheet'),
      language: f,
      value: dot[f],
      label: `${LABELS[f]} code`,
      placeholder: PLACEHOLDERS[f],
      describedBy: 'hint',
      tip: find(`#${f} .tip`),
      onInput: (value) => edit(f, value),
      history,
      onMove: move,
      membersAt: (at) => run('membersAt', at),
    })
  session = createSession(dot, foreign, find('#result'), history, showStatus)
  const commands = createCommands({ history, session, layout, tell, move, showTitle, setPublic })
  setPublic(isPublicDot(currentDot()))
  addEventListener('synced', () => setPublic(isPublicDot(currentDot())))
  measure()
  if (notice) session.report(notice, notice, 'high') // Over the title of the page.

  const logo = find('.logo')
  title.addEventListener('input', () => edit('title', showTitle(title.value)))
  for (const key of document.querySelectorAll<HTMLElement>('.skip .key')) key.addEventListener('click', () => {
    // The result is always in sight: going to it leaves the editors where they are.
    if (key.dataset.to === 'result') find('#result iframe:not([inert])').focus()
    else layout.go(key.dataset.to as Place, true)
  })
  logo.addEventListener('click', () => commands.openDots())
  find('.copy').addEventListener('click', () => commands.share())

  // A dot from someone else is there to be looked at, all others to go on with.
  // Not into the editor on a touch screen: no keyboard opens without a tap.
  layout.go(foreign ? 'result' : session.cursor ?? 'html', !foreign && !matchMedia('(pointer: coarse)').matches)
  if (signedIn !== undefined) commands.arrive(signedIn)
}
