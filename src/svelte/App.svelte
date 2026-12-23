<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { createEditor } from '../editor/editor'
  import { createHistory } from '../editor/history'
  import { createCommands } from '../core/commands'
  import { createLayout, type Layout, type Place } from '../core/layout'
  import { applyTheme, type Theme } from '../core/theme'
  import { transition } from '../core/transition'
  import { FIELDS, LABELS, type Field, type Dot } from '../core/dot'
  import { acceptDrops } from '../core/pick'
  import { createSession, type Session, type Status } from '../core/session'
  import { LINK, PLACEHOLDERS } from '../core/ui'
  import LOGO from '../logo.svg'

  const PLACES = Object.entries({ ...LABELS, result: 'Result' }) as [Place, string][]

  const props: { dot: Dot; foreign: boolean; notice: string } = $props()
  // The dot is only read once: the editors own the text from here on.
  const { dot, foreign, notice } = untrack(() => props)
  let title = $state(dot.title)
  let status = $state<Status>({ text: '' })
  let blank = $state(false)
  let place = $state<Place>('html')
  const history = createHistory()
  const hosts = {} as Record<Field, HTMLDivElement>
  let sheet: HTMLDivElement
  let preview: HTMLElement
  let layout: Layout
  let session: Session | undefined
  let commands: ReturnType<typeof createCommands>

  const isBlank = () => FIELDS.every((f) => !session!.dot[f].trim())
  const edit = (field: Field | 'title', value: string) => {
    if (session?.edit(field, value)) blank = isBlank()
  }
  // Only for what was asked for. Autosave stays silent: it would talk over typing.
  const tell = (message: string) => document.ariaNotify(message)

  const move = (action: 'undo' | 'redo') => {
    const field = history[action]() as Field | undefined
    // Names the language, because the change may be in another one, or behind the result.
    if (field) tell(`${action === 'undo' ? 'Undone' : 'Redone'} in ${LABELS[field]}`)
  }
  const duplicate = async () => {
    const name = await session!.duplicate()
    if (name) tell(`Duplicated: this is now ${(title = name)}`)
  }
  const switchTheme = (to: Theme) => {
    transition('theme', () => applyTheme(to))
    tell(`Theme: ${to}`)
  }

  $effect(() => {
    document.title = `${title || 'Untitled'} · dotfivepen`
  })

  onMount(() => {
    layout = createLayout((to) => (place = to))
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
    session = createSession(dot, foreign, preview, history, (to) => (status = to))
    if (notice) session.report(notice)
    blank = isBlank()
    commands = createCommands({ history, session, layout, tell, move, duplicate, switchTheme })
    acceptDrops((file) => {
      // The bar says it if the file cannot be used.
      layout.showDots(false)
      void session!.load(file)
    })
    // A dot from someone else is there to be looked at, all others to go on with.
    layout.go(foreign ? 'result' : session.cursor ?? 'html', !foreign)
  })
</script>

<nav class="skip" aria-label="Skip to">
  {#each PLACES as [id, name] (id)}
    <button type="button" class="pill" onclick={() => layout.go(id, true)}>Skip to {name}</button>
  {/each}
</nav>
<p id="hint" hidden>Press Escape, then Tab to leave the editor</p>
<main class="app" data-view={foreign ? 'result' : 'code'}>
  <div class="sheet" id="sheet">
    <div class="code-sheet" bind:this={sheet}>
      {#each FIELDS as f (f)}
        <section id={f} aria-labelledby="{f}-label">
          <h2 id="{f}-label">{LABELS[f]}</h2>
          <div bind:this={hosts[f]}></div>
        </section>
      {/each}
    </div>
    <!-- Filled by palette.ts. -->
    <section id="dots" aria-label="Dots" tabindex="-1" hidden></section>
  </div>
  <!-- A focusable separator is a widget (ARIA window splitter), which Svelte's linter does not know. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div role="separator" tabindex="0" aria-label="Resize code and result" aria-controls="sheet"></div>
  <section class="preview" id="result" aria-label="Result" bind:this={preview}>
    <p class="blank" hidden={!blank}>Your page shows up here</p>
  </section>
</main>
<header class="bar">
  <div class="name">
    <h1>
      <button type="button" class="logo" title="Dots and search (Ctrl or ⌘ K)" onclick={() => commands.openDots()}>
        <img src={LOGO} alt="dotfivepen, dots" />
      </button>
    </h1>
    <div class="about">
      <input class="title" aria-label="Dot title" bind:value={title} autocomplete="off" oninput={() => edit('title', title)} />
      <p class={status.problem ? 'status problem' : 'status'} hidden={!status.text}>{status.text}</p>
    </div>
  </div>
  <div class="show" role="group" aria-label="Show">
    <!-- With a mouse, typing can go on at once. A finger would open the keyboard. -->
    {#each PLACES as [id, name] (id)}
      <button type="button" class="pill" aria-pressed={place === id} onclick={(e) => layout.go(id, id !== 'result' && (e as unknown as PointerEvent).pointerType === 'mouse')}>{name}</button>
    {/each}
  </div>
  <button type="button" class="pill copy" onclick={() => commands.share()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={LINK} /></svg>Copy link</button>
  <!-- keyboard.ts adds the help for on-screen keyboards. -->
</header>
