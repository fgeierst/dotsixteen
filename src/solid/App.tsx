import { createEffect, createSignal, onSettled } from 'solid-js'
import { createEditor } from '../editor/editor'
import { createHistory } from '../editor/history'
import { createLayout } from '../core/layout'
import { FIELDS, LABELS, type Field, type Dot } from '../core/dot'
import { recentDots, timeAgo, type Entry } from '../core/dots'
import { currentDot } from '../core/store'
import { copyLink, createSession, savedText, SAVING, type Session } from '../core/session'
import LOGO from '../logo.svg'

export function App(props: { dot: Dot; notice: string }) {
  // The dot is only read once: the editors own the text from here on.
  const { dot, notice } = props
  const [title, setTitle] = createSignal(dot.title)
  const [status, setStatus] = createSignal(notice || 'Edits are saved in the link')
  const [canUndo, setCanUndo] = createSignal(false)
  const [canRedo, setCanRedo] = createSignal(false)
  const [dots, setDots] = createSignal<Entry[]>([])
  const history = createHistory((undo, redo) => {
    setCanUndo(undo)
    setCanRedo(redo)
  })
  let drawer!: HTMLDialogElement
  const hosts = {} as Record<Field, HTMLDivElement>
  let main!: HTMLElement
  let preview!: HTMLDivElement
  let session!: Session

  const edit = (field: Field | 'title', value: string) => {
    if (session?.edit(field, value)) setStatus(SAVING)
  }
  // Only for results and problems. Autosave stays silent: it would talk over typing.
  const tell = (message: string) => {
    setStatus(message)
    document.ariaNotify(message)
  }

  const move = (action: 'undo' | 'redo') => {
    const field = history[action]() as Field | undefined
    // Names the pane, because the change may be in another one, or in a collapsed one.
    if (field) tell(`${action === 'undo' ? 'Undone' : 'Redone'} in ${LABELS[field]}`)
  }
  const openDrawer = () => {
    setDots(recentDots())
    drawer.showModal()
  }

  const fork = async () => {
    const name = await session.fork()
    if (name) tell(`Forked: this is now ${setTitle(name)}`)
  }

  createEffect(title, (t) => {
    document.title = `${t || 'Untitled'} · dotfivepen`
  })

  onSettled(() => {
    createLayout(main)
    for (const f of FIELDS)
      createEditor(hosts[f], {
        language: f,
        value: dot[f],
        label: `${LABELS[f]} code`,
        describedBy: `${f}-hint`,
        onInput: (value) => edit(f, value),
        history,
        onMove: move,
      })
    session = createSession(dot, preview, history, (length) => setStatus((s) => (s === SAVING ? savedText(length) : s)), tell)
    if (notice) document.ariaNotify(notice)
  })

  return (
    <>
      <header>
        <h1>
          <button type="button" class="logo" aria-haspopup="dialog" title="Recent dots" onClick={openDrawer}>
            <img src={LOGO} alt="dotfivepen, recent dots" width="32" height="32" />
          </button>
        </h1>
        <label class="title">
          <span class="visually-hidden">Dot title</span>
          <input
            value={title()}
            autocomplete="off"
            onInput={(e) => {
              setTitle(e.currentTarget.value)
              edit('title', e.currentTarget.value)
            }}
          />
        </label>
        {/* Not `disabled`: that would drop the focus at the last step. Pressing keeps the caret in the editor. */}
        <button type="button" class="icon" aria-label="Undo" title="Undo (Ctrl or ⌘ Z)" aria-disabled={canUndo() ? 'false' : 'true'} onMouseDown={(e) => e.preventDefault()} onClick={() => move('undo')}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2.5 2.5 6 6 9.5M3 6h6.5a4 4 0 0 1 0 8H7" /></svg>
        </button>
        <button type="button" class="icon redo" aria-label="Redo" title="Redo (Shift Ctrl or ⌘ Z)" aria-disabled={canRedo() ? 'false' : 'true'} onMouseDown={(e) => e.preventDefault()} onClick={() => move('redo')}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2.5 2.5 6 6 9.5M3 6h6.5a4 4 0 0 1 0 8H7" /></svg>
        </button>
        <a class="button" href="./" onClick={(e) => session.leave(e)}>New dot</a>
        <button type="button" title="Continue in a copy" onClick={fork}>Fork</button>
        <button type="button" onClick={async () => tell(await copyLink(session))}>Copy link</button>
      </header>
      <dialog class="drawer" ref={drawer} aria-labelledby="drawer-title" onClick={(e) => e.target === drawer && drawer.close()}>
        <div>
          <h2 id="drawer-title">Recent dots</h2>
          <button type="button" class="icon" aria-label="Close" onClick={() => drawer.close()}>✕</button>
          {dots().length > 0 && (
            <ul>
              {dots().map((p) => (
                <li>
                  <button type="button" aria-current={p.id === currentDot() ? 'page' : undefined} onClick={() => { drawer.close(); void session.open(p.id) }}>
                    <span>{p.title || 'Untitled'}</span> <time datetime={new Date(p.time).toISOString()}>{timeAgo(p.time)}</time>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p class="note">{dots().length ? 'Kept only in this browser.' : 'Dots you edit show up here. They are kept only in this browser.'}</p>
        </div>
      </dialog>
      <main ref={main}>
        <div class="editors" id="editors">
          {FIELDS.map((f, i) => (
            <>
              {i > 0 && <div role="separator" tabindex="0" aria-label={`Resize ${LABELS[FIELDS[i - 1]]}`} aria-controls={FIELDS[i - 1]} />}
              <section class="pane" id={f} aria-labelledby={`${f}-label`}>
                <div class="pane-head">
                  <h2 id={`${f}-label`}>
                    <button type="button" aria-expanded="true" aria-controls={`${f}-body`}>{LABELS[f]}</button>
                  </h2>
                  <p class="hint" id={`${f}-hint`}>Press Escape, then Tab to leave the editor</p>
                </div>
                <div class="editor" id={`${f}-body`} ref={(el) => (hosts[f] = el)} />
              </section>
            </>
          ))}
        </div>
        <div role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize editors" aria-controls="editors" />
        <section class="pane" id="result" aria-labelledby="result-label">
          <div class="pane-head">
            <h2 id="result-label">
              <button type="button" aria-expanded="true" aria-controls="result-body">Result</button>
            </h2>
          </div>
          <div class="preview" id="result-body" ref={preview} />
        </section>
      </main>
      <footer>
        <p class="status">{status()}</p>
        <p>Research prototype</p>
        <a href="https://github.com/fgeierst/dotfivepen">GitHub</a>
      </footer>
    </>
  )
}
