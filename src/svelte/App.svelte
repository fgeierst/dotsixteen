<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { createEditor } from '../editor/editor'
  import { createHistory } from '../editor/history'
  import { createLayout } from '../core/layout'
  import { FIELDS, LABELS, type Field, type Pen } from '../core/pen'
  import { recentPens, timeAgo, type Entry } from '../core/pens'
  import { currentPen } from '../core/store'
  import { copyLink, createSession, savedText, SAVING, type Session } from '../core/session'
  import LOGO from '../logo.svg'

  const props: { pen: Pen; notice: string } = $props()
  // The pen is only read once: the editors own the text from here on.
  const { pen, notice } = untrack(() => props)
  let title = $state(pen.title)
  let status = $state(notice || 'Edits are saved in the link')
  let canUndo = $state(false)
  let canRedo = $state(false)
  let pens = $state<Entry[]>([])
  const history = createHistory((undo, redo) => {
    canUndo = undo
    canRedo = redo
  })
  let drawer: HTMLDialogElement
  const hosts = {} as Record<Field, HTMLDivElement>
  let main: HTMLElement
  let preview: HTMLDivElement
  let session: Session | undefined

  const edit = (field: Field | 'title', value: string) => {
    if (session?.edit(field, value)) status = SAVING
  }
  // Only for results and problems. Autosave stays silent: it would talk over typing.
  const tell = (message: string) => {
    status = message
    document.ariaNotify(message)
  }

  const move = (action: 'undo' | 'redo') => {
    const field = history[action]() as Field | undefined
    // Names the pane, because the change may be in another one, or in a collapsed one.
    if (field) tell(`${action === 'undo' ? 'Undone' : 'Redone'} in ${LABELS[field]}`)
  }
  const openDrawer = () => {
    pens = recentPens()
    drawer.showModal()
  }

  $effect(() => {
    document.title = `${title || 'Untitled'} · dotfivepen`
  })

  onMount(() => {
    createLayout(main)
    for (const f of FIELDS)
      createEditor(hosts[f], {
        language: f,
        value: pen[f],
        label: `${LABELS[f]} code`,
        describedBy: `${f}-hint`,
        onInput: (value) => edit(f, value),
        history,
        onMove: move,
      })
    session = createSession(pen, preview, history, (length) => (status = status === SAVING ? savedText(length) : status), tell)
    if (notice) document.ariaNotify(notice)
  })
</script>

<header>
  <h1>
    <button type="button" class="logo" aria-haspopup="dialog" title="Recent pens" onclick={openDrawer}>
      <img src={LOGO} alt="dotfivepen, recent pens" width="32" height="32" />
    </button>
  </h1>
  <label class="title">
    <span class="visually-hidden">Pen title</span>
    <input bind:value={title} autocomplete="off" oninput={() => edit('title', title)} />
  </label>
  <p class="status">{status}</p>
  <!-- Not `disabled`: that would drop the focus at the last step. Pressing keeps the caret in the editor. -->
  <button type="button" class="icon" aria-label="Undo" title="Undo (Ctrl or ⌘ Z)" aria-disabled={!canUndo} onmousedown={(e) => e.preventDefault()} onclick={() => move('undo')}>
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2.5 2.5 6 6 9.5M3 6h6.5a4 4 0 0 1 0 8H7" /></svg>
  </button>
  <button type="button" class="icon redo" aria-label="Redo" title="Redo (Shift Ctrl or ⌘ Z)" aria-disabled={!canRedo} onmousedown={(e) => e.preventDefault()} onclick={() => move('redo')}>
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2.5 2.5 6 6 9.5M3 6h6.5a4 4 0 0 1 0 8H7" /></svg>
  </button>
  <a class="button" href="./" onclick={(e) => session!.leave(e)}>New pen</a>
  <button type="button" onclick={async () => tell(await copyLink(session!))}>Copy link</button>
</header>
<!-- The click is only for the backdrop; the keyboard has Escape and the button. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog class="drawer" bind:this={drawer} aria-labelledby="drawer-title" onclick={(e) => e.target === drawer && drawer.close()}>
  <div>
    <h2 id="drawer-title">Recent pens</h2>
    <button type="button" class="icon" aria-label="Close" onclick={() => drawer.close()}>✕</button>
    {#if pens.length}
      <ul>
        {#each pens as p (p.id)}
          <li>
            <button type="button" aria-current={p.id === currentPen() ? 'page' : undefined} onclick={() => { drawer.close(); void session!.open(p.id) }}>
              <span>{p.title || 'Untitled'}</span> <time datetime={new Date(p.time).toISOString()}>{timeAgo(p.time)}</time>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
    <p class="note">{pens.length ? 'Kept only in this browser.' : 'Pens you edit show up here. They are kept only in this browser.'}</p>
  </div>
</dialog>
<main bind:this={main}>
  <div class="editors" id="editors">
    {#each FIELDS as f, i (f)}
      {#if i > 0}
        <!-- A focusable separator is a widget (ARIA window splitter), which Svelte's linter does not know. -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div role="separator" tabindex="0" aria-label="Resize {LABELS[FIELDS[i - 1]]}" aria-controls={FIELDS[i - 1]}></div>
      {/if}
      <section class="pane" id={f} aria-labelledby="{f}-label">
        <div class="pane-head">
          <h2 id="{f}-label">
            <button type="button" aria-expanded="true" aria-controls="{f}-body">{LABELS[f]}</button>
          </h2>
          <p class="hint" id="{f}-hint">Press Escape, then Tab to leave the editor</p>
        </div>
        <div class="editor" id="{f}-body" bind:this={hosts[f]}></div>
      </section>
    {/each}
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize editors" aria-controls="editors"></div>
  <section class="pane" id="result" aria-labelledby="result-label">
    <div class="pane-head">
      <h2 id="result-label">
        <button type="button" aria-expanded="true" aria-controls="result-body">Result</button>
      </h2>
    </div>
    <div class="preview" id="result-body" bind:this={preview}></div>
  </section>
</main>
