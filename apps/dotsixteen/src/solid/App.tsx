import { createEffect, createSignal, onSettled } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { createEditor } from '@dotsixteen/dot/editor/editor'
import { createHistory } from '@dotsixteen/dot/editor/history'
import { run } from '@dotsixteen/dot/background'
import { createCommands } from '../core/commands'
import { createLayout, type Layout, type Place } from '../core/layout'
import { applyTheme, type Theme } from '../core/theme'
import { transition } from '../core/transition'
import { FIELDS, LABELS, type Field, type Dot } from '@dotsixteen/dot/dot'
import { acceptDrops } from '../core/pick'
import { createSession, type Session, type Status } from '../core/session'
import { SIXTEEN, LINK, PLAY, PLACEHOLDERS } from '../core/ui'

/** Long code would take too long to read out. */
const inWords = (code: string, what: string) => {
  const lines = code.split('\n').length
  return code && `${lines > 1 ? `${lines} lines` : code.length > 60 ? `${code.length} characters` : code.trim() || 'space'} ${what}`
}

/** For `ref`: children that stay as they are. JSX could change them later, and Solid has 2.5 kB of code for that. */
const fill = (children: JSX.Element[]) => (el: HTMLElement) => el.append(...(children as Node[]))

const PLACES = Object.entries({ ...LABELS, result: 'Result' }) as [Place, string][]

export function App(props: { dot: Dot; foreign: boolean; notice: string }) {
  // The dot is only read once: the editors own the text from here on.
  const { dot, foreign, notice } = props
  const [title, setTitle] = createSignal(dot.title)
  const [status, setStatus] = createSignal<Status>({ text: '' })
  const [blank, setBlank] = createSignal(false)
  const [shown, setShown] = createSignal<Place>()
  const history = createHistory()
  const hosts = {} as Record<Field, HTMLDivElement>
  let sheet!: HTMLDivElement
  let preview!: HTMLElement
  let layout!: Layout
  let session!: Session
  let commands!: ReturnType<typeof createCommands>

  const isBlank = () => FIELDS.every((f) => f === 'md' || !session.dot[f].trim())
  const edit = (field: Field | 'title', value: string) => {
    if (session?.edit(field, value)) setBlank(isBlank())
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
  const fork = async () => {
    const name = await session.fork()
    if (name) tell(`Forked: this is now ${setTitle(name)}`)
  }
  const switchTheme = (to: Theme) => transition('theme', () => applyTheme(to))

  createEffect(title, (t) => {
    document.title = `${t || 'Untitled'} · dotsixteen`
  })

  onSettled(() => {
    layout = createLayout((place) => setShown(place))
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
        membersAt: (at) => run('membersAt', at),
      })
    session = createSession(dot, foreign, preview, history, setStatus)
    commands = createCommands({ history, session, layout, tell, move, fork, switchTheme })
    setBlank(isBlank())
    if (notice) session.report(notice, notice, 'high') // Over the title of the page.
    acceptDrops((file) => {
      // The bar says it if the file cannot be used.
      document.querySelector<HTMLDialogElement>('dialog[open]')?.close()
      void session.load(file)
    })
    // A dot from someone else is there to be looked at, all others to go on with.
    // Not into the editor on a touch screen: no keyboard opens without a tap.
    layout.go(foreign ? 'result' : session.cursor ?? 'html', !foreign && !matchMedia('(pointer: coarse)').matches)
  })

  return (
    <>
      <nav class="skip" aria-label="Skip to" ref={fill(PLACES.map(([id, name]) => (
        <button type="button" class="key" onClick={() => layout.go(id, true)} textContent={`Skip to ${name}`} />
      )))} />
      <p id="hint" hidden>Press Escape, then Tab to leave the editor</p>
      <main class="app" data-view={foreign ? 'result' : 'code'}>
        <h1 class="spoken">dotsixteen</h1>
        <div class="sheet" id="sheet">
          <div class="code-sheet" ref={[(el) => (sheet = el), fill(FIELDS.map((f) => (
            <section id={f} aria-labelledby={`${f}-label`}>
              {/* With a mouse, typing can go on at once. A finger would open the keyboard. */}
              <h2><button type="button" id={`${f}-label`} title="Show this alone, or all" aria-pressed={shown() === f ? 'true' : 'false'} onClick={(e) => layout.toggle(f, (e as unknown as PointerEvent).pointerType === 'mouse')} textContent={LABELS[f]} /></h2>
              <div ref={(el) => (hosts[f] = el)} />
            </section>
          )))]} />
        </div>
        <div role="separator" tabindex="0" aria-label="Resize code and result" title="Drag to resize. A click hides the code, or brings it back." aria-controls="sheet" />
        <section class="preview" id="result" aria-label="Result" ref={preview}>
          <p class="blank" hidden={!blank()}>Your page shows up here</p>
        </section>
      </main>
      <header class="bar">
        <button type="button" class="key logo" aria-label="dotsixteen, dots" title="Dots and search (Ctrl or ⌘ K)" onClick={() => commands.openDots()}>
          <svg viewBox="0 0 8 5" aria-hidden="true"><path d={SIXTEEN} /><path class="hot" d="M.5 4.5h0" /></svg>
        </button>
        {/* knob.ts makes it turn. */}
        <div class="knob" role="slider" tabindex="0" aria-label="Time" aria-valuenow="0" title="Turn left to undo, right to redo. A click undoes.">time</div>
        {/* replay.ts makes it play. */}
        <button type="button" class="key play" aria-label="Replay" aria-disabled="true"><svg viewBox="0 0 12 15" aria-hidden="true"><path d={PLAY} /></svg></button>
        <div class="screen">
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
            <p class={status().problem ? 'status problem' : 'status'} hidden={!status().text} textContent={status().text} />
          </div>
          <span class="size" title="Length of the link" textContent={status().size ?? ''} />
        </div>
        <button type="button" class="key dark copy" aria-label="Copy link" title="Copy link" onClick={() => commands.share()}><svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d={LINK} /></svg></button>
        {/* keyboard.ts adds the help for on-screen keyboards. */}
      </header>
    </>
  )
}
