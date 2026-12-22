import { createEffect, createSignal, onSettled } from 'solid-js'
import { createEditor } from '../editor/editor'
import { FIELDS, LABELS, type Field, type Pen } from '../core/pen'
import { copyLink, createSession, LOOP_STOPPED, savedText, SAVING, type Session } from '../core/session'

export function App(props: { pen: Pen; notice: string }) {
  // The pen is only read once: the editors own the text from here on.
  const { pen, notice } = props
  const [title, setTitle] = createSignal(pen.title)
  const [status, setStatus] = createSignal(notice || 'Edits are saved in the link')
  const hosts = {} as Record<Field, HTMLDivElement>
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
    for (const f of FIELDS)
      createEditor(hosts[f], {
        language: f,
        value: pen[f],
        label: `${LABELS[f]} code`,
        describedBy: `${f}-hint`,
        onInput: (value) => edit(f, value),
      })
    session = createSession(pen, preview, (length) => setStatus((s) => (s === SAVING ? savedText(length) : s)), () => tell(LOOP_STOPPED))
    if (notice) document.ariaNotify(notice)
  })

  return (
    <>
      <header>
        <h1>dotfivepen</h1>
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
      <main>
        {FIELDS.map((f) => (
          <section class="pane" aria-labelledby={`${f}-label`}>
            <div class="pane-head">
              <h2 id={`${f}-label`}>{LABELS[f]}</h2>
              <p class="hint" id={`${f}-hint`}>Press Escape, then Tab to leave the editor</p>
            </div>
            <div class="editor" ref={(el) => (hosts[f] = el)} />
          </section>
        ))}
        <section class="pane" aria-labelledby="result-label">
          <div class="pane-head"><h2 id="result-label">Result</h2></div>
          <div class="preview" ref={preview} />
        </section>
      </main>
    </>
  )
}
