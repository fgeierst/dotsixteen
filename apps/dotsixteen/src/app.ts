// The editor page: puts the markup from index.html into the page and connects its parts.
import { createEditor } from '@dotsixteen/dot/editor/editor'
import { createAppHistory } from '@dotsixteen/dot/editor/app-history'
import { run } from '@dotsixteen/dot/background'
import { FIELDS, LABELS, type Field, type Dot } from '@dotsixteen/dot/dot'
import { createCommands } from './core/commands'
import { createLayout, type Place } from './core/layout'
import { createSession, type Session, type Status } from './core/session'
import { locOf, PLACEHOLDERS } from './core/ui'

/** Long code would take too long to read out. */
const inWords = (code: string, what: string) => {
  const lines = code.split('\n').length
  return code && `${lines > 1 ? `${lines} lines` : code.length > 60 ? `${code.length} characters` : code.trim() || 'space'} ${what}`
}

/** Not if it is the same: this follows every key press, and the browser would lay it out again. */
const write = (el: HTMLElement, text: string) => {
  if (el.textContent !== text) el.textContent = text
}

export function mount(host: HTMLElement, dot: Dot, foreign: boolean, notice: string, signedIn?: string) {
  host.append(document.querySelector('template')!.content)
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)!
  const history = createAppHistory()
  let session!: Session

  const title = find<HTMLInputElement>('.title')
  const showTitle = (name: string) => {
    title.value = name
    document.title = `${name || 'Untitled'} · dotsixteen`
    return name
  }
  const status = find('.status')
  const showStatus = ({ text, problem = false }: Status) => {
    write(status, text)
    status.hidden = !text
    status.toggleAttribute('data-problem', problem)
    find('.loc').hidden = problem // It needs the room.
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
    const step = history[action]()
    if (!step) return tell(`Nothing to ${action}`)
    layout.reveal(step.field as Field)
    // Names the language, because the change may be in another one, or behind the result.
    tell(`${action === 'undo' ? 'Undone' : 'Redone'} in ${LABELS[step.field as Field]}: ${[inWords(step.removed, 'removed'), inWords(step.added, 'added')].filter(Boolean).join(', ')}`)
  }

  if (foreign) {
    find('main').dataset.view = 'result'
    host.dataset.foreign = '' // The logo stays beside the way to the code.
  }
  showTitle(dot.title)
  const layout = createLayout((place) => {
    for (const f of FIELDS) find(`#${f}-label`).ariaPressed = String(place === f)
  })
  for (const f of FIELDS)
    createEditor(find(`#${f} div`), {
      scroller: find('.code-sheet'),
      language: f,
      value: dot[f],
      label: `${LABELS[f]} code`,
      placeholder: PLACEHOLDERS[f],
      describedBy: 'hint',
      onInput: (value) => edit(f, value),
      history,
      onMove: move,
      membersAt: (at) => run('membersAt', at),
    })
  session = createSession(dot, foreign, find('#result'), history, showStatus)
  const commands = createCommands({ history, session, layout, tell, move, showTitle })
  measure()
  if (notice) session.report(notice, notice, 'high') // Over the title of the page.

  title.addEventListener('input', () => edit('title', showTitle(title.value)))
  for (const key of host.querySelectorAll<HTMLElement>('.skip .key')) key.addEventListener('click', () => layout.go(key.dataset.to as Place, true))
  // With a mouse, typing can go on at once. A finger would open the keyboard.
  for (const f of FIELDS) find(`#${f}-label`).addEventListener('click', (e) => layout.toggle(f, (e as PointerEvent).pointerType === 'mouse'))
  find('.logo').addEventListener('click', () => commands.openDots())
  find('.copy').addEventListener('click', () => commands.share())

  // A dot from someone else is there to be looked at, all others to go on with.
  // Not into the editor on a touch screen: no keyboard opens without a tap.
  layout.go(foreign ? 'result' : session.cursor ?? 'html', !foreign && !matchMedia('(pointer: coarse)').matches)
  if (signedIn !== undefined) commands.arrive(signedIn)
}
