import { createEffect, createSignal, onSettled } from 'solid-js'
import { createEditor } from '../editor/editor'
import { createHistory } from '../editor/history'
import { createCommands } from '../core/commands'
import { createLayout, skipTo } from '../core/layout'
import { applyTheme, currentTheme, THEMES, type Theme } from '../core/theme'
import { transition } from '../core/transition'
import { FIELDS, LABELS, type Field, type Dot } from '../core/dot'
import { recentDots, timeAgo, type Entry } from '../core/dots'
import { currentDot, previewLink } from '../core/store'
import { acceptDrops, pickFile } from '../core/pick'
import { copyLink, copyMarkdown, createSession, savedText, saveHtml, SAVING, type Session } from '../core/session'
import LOGO from '../logo.svg'

/** Long code would take too long to read out. */
const inWords = (code: string, what: string) => {
  const lines = code.split('\n').length
  return code && `${lines > 1 ? `${lines} lines` : code.length > 60 ? `${code.length} characters` : code.trim() || 'space'} ${what}`
}

/** Tab moves on past the end of a menu. Then it would only be in the way. */
const closeBehind = (e: FocusEvent & { currentTarget: HTMLElement }) => {
  if (e.relatedTarget && !e.currentTarget.parentElement!.contains(e.relatedTarget as Node)) e.currentTarget.hidePopover()
}

export function App(props: { dot: Dot; notice: string }) {
  // The dot is only read once: the editors own the text from here on.
  const { dot, notice } = props
  const [title, setTitle] = createSignal(dot.title)
  const [status, setStatus] = createSignal(notice || 'Edits are saved in the link')
  const [canUndo, setCanUndo] = createSignal(false)
  const [canRedo, setCanRedo] = createSignal(false)
  const [theme, setTheme] = createSignal(currentTheme())
  const [view, setView] = createSignal(previewLink())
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
  let openPalette!: () => void

  const edit = (field: Field | 'title', value: string) => {
    if (session?.edit(field, value)) setStatus(SAVING)
  }
  // Only for results and problems. Autosave stays silent: it would talk over typing.
  // `spoken` adds what others see in the page, or is empty for what is no news.
  const tell = (message: string, spoken = message, priority: 'normal' | 'high' = 'normal') => {
    if (message) setStatus(message)
    if (spoken) document.ariaNotify(spoken, { priority })
  }

  const move = (action: 'undo' | 'redo') => {
    const step = history[action]()
    if (!step) return tell(`Nothing to ${action}`)
    // Names the pane, because the change may be in another one, or in a collapsed one.
    const message = `${action === 'undo' ? 'Undone' : 'Redone'} in ${LABELS[step.field as Field]}`
    tell(message, `${message}: ${[inWords(step.removed, 'removed'), inWords(step.added, 'added')].filter(Boolean).join(', ')}`)
  }
  const openDrawer = () => {
    setDots(recentDots())
    drawer.showModal()
  }

  const fork = async () => {
    const name = await session.fork()
    setView(previewLink())
    if (name) tell(`Forked: this is now ${setTitle(name)}`)
  }

  const switchTheme = (to: Theme) => transition('theme', () => setTheme(applyTheme(to)))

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
        describedBy: 'hint',
        onInput: (value) => edit(f, value),
        history,
        onMove: move,
      })
    session = createSession(dot, preview, history, (length, again) => {
      setStatus((s) => (s === SAVING ? savedText(length) : s))
      if (again) document.ariaNotify('Saved in the link again')
    }, tell)
    openPalette = createCommands({ session, tell, move, fork, openDrawer, switchTheme: (to) => { switchTheme(to); tell(`Theme: ${to}`) } })
    acceptDrops(session.load)
    if (notice) tell(notice, notice, 'high') // Over the title of the page.
  })

  return (
    <>
      <nav class="skip" aria-label="Skip to">
        {Object.entries({ ...LABELS, result: 'Result' }).map(([id, name]) => <button type="button" onClick={() => skipTo(id)}>Skip to {name}</button>)}
      </nav>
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
        <p class="status">{status()}</p>
        {/* Not `disabled`: that would drop the focus at the last step. Pressing keeps the caret in the editor. */}
        <button type="button" class="icon" aria-label="Undo" title="Undo (Ctrl or ⌘ Z)" aria-disabled={canUndo() ? 'false' : 'true'} onMouseDown={(e) => e.preventDefault()} onClick={() => move('undo')}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2.5 2.5 6 6 9.5M3 6h6.5a4 4 0 0 1 0 8H7" /></svg>
        </button>
        <button type="button" class="icon redo" aria-label="Redo" title="Redo (Shift Ctrl or ⌘ Z)" aria-disabled={canRedo() ? 'false' : 'true'} onMouseDown={(e) => e.preventDefault()} onClick={() => move('redo')}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2.5 2.5 6 6 9.5M3 6h6.5a4 4 0 0 1 0 8H7" /></svg>
        </button>
        <button type="button" class="icon" aria-label="Search and commands" title="Search and commands (Ctrl or ⌘ K)" aria-haspopup="dialog" onClick={() => openPalette()}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M10.5 10.5 14 14" /></svg>
        </button>
        <div class="split">
          <a class="button" href="./" onClick={(e) => session.leave(e)}>New dot</a>
          <button type="button" aria-label="More ways to start" title="More ways to start" popovertarget="start-menu"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg></button>
          <div class="menu" id="start-menu" popover="auto" onFocusOut={closeBehind} onClick={(e) => e.currentTarget.hidePopover()}>
            <button type="button" title="Continue in a copy" onClick={fork}>Fork</button>
            <button type="button" title="Or drop a file on the page" onClick={() => pickFile(session.load)}>Load HTML file…</button>
          </div>
        </div>
        {/* noopener: its own process, so a slow dot there does not slow down typing here. */}
        <a class="button" href={view()} target="_blank" rel="noopener" title="Show only the result, in a new tab that follows your edits">Preview</a>
        <div class="split">
          <button type="button" onClick={async () => tell(await copyLink(session))}>Copy link</button>
          <button type="button" aria-label="More ways to share" title="More ways to share" popovertarget="share-menu"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg></button>
          <div class="menu" id="share-menu" popover="auto" onFocusOut={closeBehind} onClick={(e) => e.currentTarget.hidePopover()}>
            <button type="button" onClick={async () => tell(await saveHtml(session))}>Save as HTML</button>
            <button type="button" onClick={async () => tell(await copyMarkdown(session))}>Copy as Markdown</button>
          </div>
        </div>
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
          <div class="note">
            <p>{dots().length ? 'Kept only in this browser.' : 'Dots you edit show up here. They are kept only in this browser.'}</p>
            <label>
              Theme
              <select onChange={(e) => switchTheme(e.currentTarget.value as Theme)}>
                {THEMES.map((t) => <option value={t} selected={t === theme()}>{t[0].toUpperCase() + t.slice(1)}</option>)}
              </select>
            </label>
            <p>dotfivepen is a research prototype. <a href="https://github.com/fgeierst/dotfivepen">See it on GitHub</a></p>
          </div>
        </div>
      </dialog>
      <p id="hint" hidden>Press Escape, then Tab to leave the editor</p>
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
    </>
  )
}
