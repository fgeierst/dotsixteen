import { createEffect, createSignal, onSettled } from 'solid-js'
import { createEditor } from '../editor/editor'
import { createHistory } from '../editor/history'
import { createCommands } from '../core/commands'
import { createLayout, type Layout, type Place } from '../core/layout'
import { attempt } from '../core/dots'
import { applyTheme, type Theme } from '../core/theme'
import { transition } from '../core/transition'
import { FIELDS, LABELS, type Field, type Dot } from '../core/dot'
import { acceptDrops } from '../core/pick'
import { createSession, type Session, type Status } from '../core/session'
import { LINK, PLACEHOLDERS } from '../core/ui'
import LOGO from '../logo.svg'

/** Long code would take too long to read out. */
const inWords = (code: string, what: string) => {
  const lines = code.split('\n').length
  return code && `${lines > 1 ? `${lines} lines` : code.length > 60 ? `${code.length} characters` : code.trim() || 'space'} ${what}`
}

const PLACES = Object.entries({ ...LABELS, result: 'Result' }) as [Place, string][]

export function App(props: { dot: Dot; foreign: boolean; notice: string }) {
  // The dot is only read once: the editors own the text from here on.
  const { dot, foreign, notice } = props
  const [title, setTitle] = createSignal(dot.title)
  const [status, setStatus] = createSignal<Status>({ text: '' })
  const [blank, setBlank] = createSignal(false)
  const [tabMoves, setTabMoves] = createSignal(attempt(() => localStorage.tab) === 'moves')
  const [place, setPlace] = createSignal<Place>('html')
  const history = createHistory()
  const hosts = {} as Record<Field, HTMLDivElement>
  let sheet!: HTMLDivElement
  let preview!: HTMLElement
  let layout!: Layout
  let session!: Session
  let commands!: ReturnType<typeof createCommands>

  const isBlank = () => FIELDS.every((f) => !session.dot[f].trim())
  const edit = (field: Field | 'title', value: string) => {
    if (session?.edit(field, value)) setBlank(isBlank())
  }
  // Only for what was asked for. Autosave stays silent: it would talk over typing.
  const tell = (message: string) => document.ariaNotify(message)

  const move = (action: 'undo' | 'redo') => {
    const step = history[action]()
    if (!step) return tell(`Nothing to ${action}`)
    // Names the language, because the change may be in another one, or behind the result.
    tell(`${action === 'undo' ? 'Undone' : 'Redone'} in ${LABELS[step.field as Field]}: ${[inWords(step.removed, 'removed'), inWords(step.added, 'added')].filter(Boolean).join(', ')}`)
  }
  const duplicate = async () => {
    const name = await session.duplicate()
    if (name) tell(`Duplicated: this is now ${setTitle(name)}`)
  }
  const toggleTab = () => {
    const moves = !tabMoves()
    setTabMoves(moves)
    attempt(() => (localStorage.tab = moves ? 'moves' : 'indents'))
    tell(moves ? 'Tab moves the focus' : 'Tab indents')
  }
  const switchTheme = (to: Theme) => transition('theme', () => applyTheme(to))

  createEffect(title, (t) => {
    document.title = `${t || 'Untitled'} · dotfivepen`
  })

  onSettled(() => {
    layout = createLayout(setPlace)
    for (const f of FIELDS)
      createEditor(hosts[f], {
        scroller: sheet,
        language: f,
        value: dot[f],
        label: `${LABELS[f]} code`,
        placeholder: PLACEHOLDERS[f],
        describedBy: 'hint',
        onInput: (value) => edit(f, value),
        history,
        onMove: move,
      })
    session = createSession(dot, foreign, preview, history, setStatus)
    if (notice) session.report(notice, notice, 'high') // Over the title of the page.
    setBlank(isBlank())
    commands = createCommands({ history, session, layout, tell, move, duplicate, switchTheme, tabMoves, toggleTab })
    acceptDrops((file) => {
      // The bar says it if the file cannot be used.
      document.querySelector<HTMLDialogElement>('dialog[open]')?.close()
      void session.load(file)
    })
    // A dot from someone else is there to be looked at, all others to go on with.
    layout.go(foreign ? 'result' : session.cursor ?? 'html', !foreign)
  })

  return (
    <>
      <nav class="skip" aria-label="Skip to">
        {PLACES.map(([id, name]) => <button type="button" class="pill" onClick={() => layout.go(id, true)}>Skip to {name}</button>)}
      </nav>
      <p id="hint" hidden>{tabMoves() ? 'Tab leaves the editor. Control M: Tab indents' : 'Press Escape, then Tab to leave the editor'}</p>
      <main class="app" data-tab-moves={tabMoves() ? '' : undefined} data-view={foreign ? 'result' : 'code'}>
        <div class="sheet" id="sheet">
          <div class="code-sheet" ref={sheet}>
            {FIELDS.map((f) => (
              <section id={f} aria-labelledby={`${f}-label`}>
                <h2 id={`${f}-label`}>{LABELS[f]}</h2>
                <div ref={(el) => (hosts[f] = el)} />
              </section>
            ))}
          </div>
        </div>
        <div role="separator" tabindex="0" aria-label="Resize code and result" aria-controls="sheet" />
        <section class="preview" id="result" aria-label="Result" ref={preview}>
          <p class="blank" hidden={!blank()}>Your page shows up here</p>
        </section>
      </main>
      <header class="bar">
        <div class="name">
          <h1>
            <button type="button" class="logo" title="Dots and search (Ctrl or ⌘ K)" onClick={() => commands.openDots()}>
              <img src={LOGO} alt="dotfivepen, dots" />
            </button>
          </h1>
          <div class="about">
            <input
              class="title"
              aria-label="Dot title"
              value={title()}
              autocomplete="off"
              onInput={(e) => {
                setTitle(e.currentTarget.value)
                edit('title', e.currentTarget.value)
              }}
            />
            <p class={status().problem ? 'status problem' : 'status'} hidden={!status().text}>{status().text}</p>
          </div>
        </div>
        <div class="show" role="group" aria-label="Show">
          {/* With a mouse, typing can go on at once. A finger would open the keyboard. */}
          {PLACES.map(([id, name]) => <button type="button" class="pill" aria-pressed={place() === id ? 'true' : 'false'} onClick={(e) => layout.go(id, id !== 'result' && (e as unknown as PointerEvent).pointerType === 'mouse')}>{name}</button>)}
        </div>
        <button type="button" class="pill copy" onClick={() => commands.share()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={LINK} /></svg>Copy link</button>
        {/* keyboard.ts adds the help for on-screen keyboards. */}
      </header>
    </>
  )
}
