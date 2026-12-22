<script lang="ts">
  import { onMount, untrack } from 'svelte'
    import { createEditor } from '../editor/editor'
  import { FIELDS, LABELS, type Field, type Pen } from '../core/pen'
  import { copyLink, createSession, LOOP_STOPPED, savedText, SAVING, type Session } from '../core/session'

  const props: { pen: Pen; notice: string } = $props()
  // The pen is only read once: the editors own the text from here on.
  const { pen, notice } = untrack(() => props)
  let title = $state(pen.title)
  let status = $state(notice || 'Edits are saved in the link')
  const hosts = {} as Record<Field, HTMLDivElement>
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
    for (const f of FIELDS)
      createEditor(hosts[f], {
        language: f,
        value: pen[f],
        label: `${LABELS[f]} code`,
        describedBy: `${f}-hint`,
        onInput: (value) => edit(f, value),
      })
    session = createSession(pen, preview, (length) => (status = status === SAVING ? savedText(length) : status), () => tell(LOOP_STOPPED))
    if (notice) document.ariaNotify(notice)
  })
</script>

<header>
  <h1>dotfivepen</h1>
  <label class="title">
    <span class="visually-hidden">Pen title</span>
    <input bind:value={title} autocomplete="off" oninput={() => edit('title', title)} />
  </label>
  <p class="status">{status}</p>
  <a class="button" href="./">New pen</a>
  <button type="button" onclick={async () => tell(await copyLink(session!))}>Copy link</button>
</header>
<main>
  {#each FIELDS as f (f)}
    <section class="pane" aria-labelledby="{f}-label">
      <div class="pane-head">
        <h2 id="{f}-label">{LABELS[f]}</h2>
        <p class="hint" id="{f}-hint">Press Escape, then Tab to leave the editor</p>
      </div>
      <div class="editor" bind:this={hosts[f]}></div>
    </section>
  {/each}
  <section class="pane" aria-labelledby="result-label">
    <div class="pane-head"><h2 id="result-label">Result</h2></div>
    <div class="preview" bind:this={preview}></div>
  </section>
</main>
