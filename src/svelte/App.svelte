<script lang="ts">
  import { onMount, untrack } from 'svelte'
    import { createEditor } from '../editor/editor'
  import { createLayout } from '../core/layout'
  import { FIELDS, LABELS, type Field, type Pen } from '../core/pen'
  import { copyLink, createSession, savedText, SAVING, type Session } from '../core/session'

  const props: { pen: Pen; notice: string } = $props()
  // The pen is only read once: the editors own the text from here on.
  const { pen, notice } = untrack(() => props)
  let title = $state(pen.title)
  let status = $state(notice || 'Edits are saved in the link')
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
      })
    session = createSession(pen, preview, (length) => (status = status === SAVING ? savedText(length) : status), tell)
    if (notice) document.ariaNotify(notice)
  })
</script>

<header>
  <h1>
    <span class="logo" aria-hidden="true">{'<.5>'}</span>
    <span class="visually-hidden">dotfivepen</span>
  </h1>
  <label class="title">
    <span class="visually-hidden">Pen title</span>
    <input bind:value={title} autocomplete="off" oninput={() => edit('title', title)} />
  </label>
  <p class="status">{status}</p>
  <a class="button" href="./">New pen</a>
  <button type="button" onclick={async () => tell(await copyLink(session!))}>Copy link</button>
</header>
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
