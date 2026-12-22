import { createEffect, createSignal, onSettled } from 'solid-js'
import { createEditor } from '../editor/editor'
import { createLayout } from '../core/layout'
import { FIELDS, LABELS, type Field, type Pen } from '../core/pen'
import { copyLink, createSession, savedText, SAVING, type Session } from '../core/session'

export function App(props: { pen: Pen; notice: string }) {
  // The pen is only read once: the editors own the text from here on.
  const { pen, notice } = props
  const [title, setTitle] = createSignal(pen.title)
  const [status, setStatus] = createSignal(notice || 'Edits are saved in the link')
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

  createEffect(title, (t) => {
    document.title = `${t || 'Untitled'} · dotfivepen`
  })

  onSettled(() => {
    createLayout(main)
    for (const f of FIELDS)
      createEditor(hosts[f], {
        language: f,
        value: pen[f],
        label: `${LABELS[f]} code`,
        describedBy: `${f}-hint`,
        onInput: (value) => edit(f, value),
      })
    session = createSession(pen, preview, (length) => setStatus((s) => (s === SAVING ? savedText(length) : s)), tell)
    if (notice) document.ariaNotify(notice)
  })

  return (
    <>
      <header>
        <h1>
          <span class="logo" aria-hidden="true">{'<.5>'}</span>
          <span class="visually-hidden">dotfivepen</span>
        </h1>
        <label class="title">
          <span class="visually-hidden">Pen title</span>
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
        <a class="button" href="./">New pen</a>
        <button type="button" onClick={async () => tell(await copyLink(session))}>Copy link</button>
      </header>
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
    </>
  )
}
