# dotfivepen

**A research prototype: what could a browser-first code editor look like, built with modern web techniques?**

Most web editors bring their own text engine, compression, dialogs and layout, from a time when browsers had none.
This one asks how far the platform itself gets us today, and measures every step.
It is a small HTML/CSS/JS playground: three editors on the left, the live result on the right.
A "dot" is stored in its own link, so there is no server and no account.

The whole app is one 33 kB page (gzipped). On a CPU slowed down 4x and simulated 4G it paints in about 0.3 s, and typing costs about 27 ms per key.

## The building blocks that make it fast

| Building block | What it gives us |
|:--|:--|
| A native `<textarea>` over highlighted lines | Editing, touch, IME and screen reader support for free; our editor code only paints |
| Only visible lines in the DOM, only changed lines rewritten | Typing stays quick in long code: 27 ms per key in a small dot, 65 in one of 50 KB |
| A tokenizer that resumes at the changed line | 76 to 56 ms per key in a 50 KB dot |
| JS and CSS inlined in the page | One request instead of a chain: first paint 17% sooner |
| `CompressionStream` and `Uint8Array.toBase64` | Dots fit in links without a compression library |
| A web worker | Compressing and checking for endless loops never block typing |
| A sandboxed, double-buffered `<iframe>` | Isolation, and no white flash when the result reloads |
| HTML and CSS edits patched into the running page | They show in about one frame (9 to 17 ms) at full CPU speed; HTML used to take 166 ms |
| A spare iframe, ready before it is needed | JS edits show in about 55 ms, down from 166 |
| `BroadcastChannel` | A full-page preview in another tab follows edits, without a server |
| `import()` when needed | Suggestions and Emmet (28 kB), the command palette (4 kB), and loading and saving files (2 kB) stay out of the startup |
| View transitions | Panes slide and themes crossfade in a few lines, never while typing |
| `<dialog>`, `popover`, anchor positioning, `base-select`, `field-sizing`, `ariaNotify`, CSS nesting, `light-dark()` | Things that used to need libraries or a lot of code |

## What we tried, and measured against

| Question | Compared | Outcome |
|:--|:--|:--|
| UI framework | Solid, Svelte | Solid: 14% fewer bytes, otherwise the same speed. The Svelte version is gone, see [why](docs/PERFORMANCE.md#solid-or-svelte-solid-for-its-size) |
| Editor | Plain `<textarea>`, MicroLighter, CodeJar, prism-code-editor, CodeMirror 6, Ace, Monaco | Our own, on MicroLighter's tokenizer: 9 kB against 161 kB for CodeMirror and 710 kB for Monaco, and faster per key |
| Painting colors | CSS custom highlights, spans | Spans: 14 ms per key instead of 24 |
| Undo | The browser's own, ours | Ours: scripted native edits took 3.5 s on 2,000 lines |
| WebAssembly | Brotli in WASM, fflate, lz-string, native deflate | Native: Brotli's links are 6 to 15% shorter, but it costs a 563 kB download |
| Web worker | On and off the main thread | Worker: 1 to 3 ms blocked instead of 8 to 65 |
| A custom interface font | Excalifont as a file, inlined, none | None: it delayed first paint by 30 to 40 ms |
| Updating the result | New iframe, spare iframe, `innerHTML`, patching in place | Patching for HTML and CSS, a spare iframe for JS: 3 to 10 times faster, see [how](docs/PERFORMANCE.md#from-key-press-to-result) |

All numbers, methods and caveats: [docs/PERFORMANCE.md](docs/PERFORMANCE.md). Speed budgets, modeled on [Zed's](https://github.com/zed-industries/zed/tree/main/tooling/perf), run in CI.

## Run it

```sh
npm install
npm run dev      # develop
npm run build    # static site in dist/
npm test         # in Chromium
npm run fuzz     # only the fuzz tests, see below
npm run perf     # check the performance budgets
npm run deploy   # build and upload to Cloudflare
```

`dist/` works on any static host at the root of a domain.

## Where things are

| Where | What |
|:--|:--|
| `src/editor` | The code editor: a native `<textarea>` with highlighted lines painted below it |
| `src/editor/complete.ts` | Suggestions and [Emmet](https://docs.emmet.io) on Tab; loads when an editor is first focused |
| `src/core/palette.ts` | The command palette; `commands.ts` opens it and hands it what the app can do |
| `src/core/session.ts` | What happens after an edit: render, save |
| `src/core/preview.ts` | The sandboxed result: double buffered, with a spare frame |
| `src/core/mirror.ts`, `src/core/follow.ts` | The preview tab: how the editor sends the dot, and the tab that shows it |
| `src/core/patch.ts` | Applies HTML edits to the running page |
| `src/core/worker.ts` | Off the main thread: packing the link, and stopping endless loops |
| `src/core/store.ts` | Loading and saving. **A server would go here** |
| `src/core/file.ts` | Dots as HTML files and as Markdown |
| `src/core/dots.ts` | The recent dots and their undo steps, in `localStorage` |
| `src/editor/history.ts` | Undo and redo: one stack per dot, across its three editors |
| `src/core/layout.ts` | Resizable and collapsible panes |
| `src/solid` | The UI, in Solid |

## Fuzz tests

`npm test` also runs random cases against rules that must always hold, with a fixed seed and in a few seconds:

| Test | Rules |
|:--|:--|
| `test/fuzz-editor.test.mjs` | Undoing everything restores the start, redoing it the end; edits leave the rest alone; what is painted is the text |
| `test/fuzz-session.test.mjs` | In any order of edits, slow saves, forks, Back and reloads, the link, the recent dots and the preview tabs end up with what was typed. Runs in a simulated browser, `test/browser-sim.mjs` |
| `test/fuzz-dots.test.mjs` | The recent dots match a simple list, also when storage is full or refuses to write |
| `test/fuzz-file.test.mjs` | Loading an HTML file loses no text; saving a dot and loading it again keeps its meaning |
| `test/fuzz-loops.test.mjs` | Code with the loop guard behaves the same, and the guard runs once per round |

Search longer, with other cases, for example before a release:

```sh
SEED=random ITERATIONS=5000 npm run fuzz
```

A failure prints the smallest case it found and the command that replays it (`SEED=<seed>:<path> …`). Turn a real bug into an ordinary test, like those at the end of `test/fuzz-session.test.mjs`.
`SEED` and `ITERATIONS` also work for the random tests in `test/patch.test.mjs` and `test/editor.test.mjs`.

## Limits

- **A prototype:** tested automatically in Chromium only.
- **Links** hold about 1 MB, which is several megabytes of code. Some chat and mail apps cut off long links, so the app warns from 8 kB (about 15 kB of code).
- **Recent dots:** the logo opens the last 50 dots edited in this browser, each with its undo steps. When storage is full, the oldest go first. The link stays the real copy. New versions keep reading what older ones stored.
- **HTML edits** show at once, but new elements only react after the script has run again, 150 ms later. That resets the dot's state; dots without scripts keep it.
- **Preview** opens only the result, full page, in a new tab that follows your edits. It needs the editor open in the same browser: its link holds no code, so it cannot be used to show others a full-page fake under this domain. Share dots with Copy link. While a preview is open the dot runs in both tabs, so `alert` and `fetch` happen twice. Opening another dot in the editor leaves the preview at its last result.
- **Forks** are separate dots: Fork keeps the original in the recent dots, and Back returns to it.
- **Files:** Load HTML file (or dropping one on the page) opens it as a new dot; the one before stays in the recent dots. All inline styles and scripts move to the CSS and JS editors, and scripts then run at the end of the page. Those that cannot move, such as modules with imports, stay in the HTML. Files that the page refers to by a relative path are not loaded.
- **Security:** dots run in an iframe with an opaque origin and cannot reach the app or its storage. Do not add `allow-same-origin` to it.
- **Loops** in the JS pane stop after one second without a pause. Scripts written into the HTML pane are not guarded.
- **Browsers:** uses features that became [Baseline](https://web.dev/baseline) up to September 2026 (`ariaNotify`, `field-sizing`, `Uint8Array.toBase64`), without fallbacks.

## Command palette

Ctrl K (⌘ K on a Mac), or the magnifier in the header, searches the recent dots, by title and by code, and all commands. Start with `>` for commands only.
Enter opens or runs the selected one; Ctrl or ⌘ Enter opens a dot in a new tab. Opened again within 90 seconds, also after switching dots, it is as you left it. The shortcut does not work while the focus is inside the result, because that is a page of its own.

## Accessibility

**By keyboard.** Tab accepts a suggestion, expands an Emmet abbreviation (HTML and CSS) or indents; press Escape and then Tab to leave an editor. The heading of the focused editor shows this, and when Tab is about to leave.
The first Tab stops on the page are skip links to the four panes. Suggestions are an ARIA listbox: arrow keys choose, Escape closes. The command palette works the same way.
Panes collapse with the button in their heading, and resize with the arrow keys, Home and End on the divider. The focus always goes back to where it was, or to the heading of a pane that collapsed around it.

**By screen reader.** Editors are labelled native text fields. The app speaks (`ariaNotify`) when:

| When | Because |
|:--|:--|
| An action has a result that is not where the focus is: copied, saved, forked, collapsed from the palette | Others see it in the header or the page |
| A key changed the text: a suggestion, Emmet, commenting, a closing tag, undo (with what changed) | Screen readers only read out what is typed |
| A key did nothing, or Tab changed its meaning | Silence sounds like a broken key, or a trap |
| Something went wrong: a loop was stopped, a dot is too large to save | Once, not after every pause in typing, and again when it is over |
| The search in the palette has settled: how many results | The list gets shorter without a word |

It stays silent about indenting, about autosave, about every update of the result, and where a control says it itself.

**By voice.** Names contain what is visible, and are unique. Everything works with a plain click; the palette has "Enlarge HTML" and the like in place of dragging.

**Zoomed in and high contrast.** Works in a window of 320 by 256 pixels, which is 1280 by 1024 at 400%. Light and dark follow the system, or the theme chosen in the drawer; high contrast and more contrast follow the system.

`npm test` checks all this. Every test of the app ends with a check by axe; `test/a11y.test.mjs` opens every view in seven modes, and walks through the keyboard flows, where after each key the focus must be visible, marked and named.
It checks what screen readers and voice control are given, not what they make of it: **it has not been tested with real ones yet.**
