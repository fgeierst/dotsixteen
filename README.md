# dotfivepen

**A research prototype: what could a browser-first code editor look like, built with modern web techniques?**

Most web editors bring their own text engine, compression, dialogs and layout, from a time when browsers had none.
This one asks how far the platform itself gets us today, and measures every step.
It is a small HTML/CSS/JS playground: one sheet with the code, the live result, and one bar. In a wide window the two are side by side, in a tall one the result is on top.
A "dot" is stored in its own link, so there is no server and no account.

The whole app is one 32 kB page (gzipped). On a CPU slowed down 4x and simulated 4G it paints in about 0.3 s, and typing costs about 27 ms per key.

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
| `<iframe sandbox>` as a picture | The recent dots show what they look like, without storing or making images. Their scripts do not run |
| `BroadcastChannel` | The full-page result in another tab follows edits, without a server |
| `import()` when needed | Suggestions and Emmet (28 kB), the dots and their search (7 kB), and loading and saving files (2 kB) stay out of the startup |
| View transitions | The result slides over the code and themes crossfade in a few lines, never while typing |
| `popover`, anchor positioning, container queries, `field-sizing`, `ariaNotify`, CSS nesting, `light-dark()` | Things that used to need libraries or a lot of code |

## What we tried, and measured against

| Question | Compared | Outcome |
|:--|:--|:--|
| UI framework | Solid, Svelte | Solid, narrowly: 14% fewer bytes, first paint 5% sooner, same typing speed |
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
npm test         # both UIs, in Chromium
npm run perf     # check the performance budgets
npm run perf:ui  # compare Solid with Svelte
npm run deploy   # build and upload to Cloudflare
```

`dist/` works on any static host at the root of a domain.

## Where things are

| Where | What |
|:--|:--|
| `src/editor` | The code editor: a native `<textarea>` with highlighted lines painted below it |
| `src/editor/complete.ts` | Suggestions and [Emmet](https://docs.emmet.io) on Tab; loads when an editor is first focused |
| `src/core/palette.ts` | The dots, the search, and what follows on Copy link; `commands.ts` opens them and hands them what the app can do |
| `src/core/session.ts` | What happens after an edit: render, save |
| `src/core/preview.ts` | The sandboxed result: double buffered, with a spare frame |
| `src/core/mirror.ts`, `src/core/follow.ts` | The result in a tab of its own: how the editor sends the dot, and the tab that shows it |
| `src/core/patch.ts` | Applies HTML edits to the running page |
| `src/core/worker.ts` | Off the main thread: packing the link, and stopping endless loops |
| `src/core/store.ts` | Loading and saving. **A server would go here** |
| `src/core/file.ts` | Dots as HTML files and as Markdown |
| `src/core/dots.ts` | The recent dots and their undo steps, in `localStorage` |
| `src/editor/history.ts` | Undo and redo: one stack per dot, across its three editors |
| `src/core/layout.ts` | The sheet, the result and the divider |
| `src/core/keyboard.ts` | Undo, redo and symbols above an on-screen keyboard |
| `src/solid`, `src/svelte` | The same UI twice. Solid ships, because it measured faster |

## Limits

- **A prototype:** tested automatically in Chromium only.
- **Links** hold about 1 MB, which is several megabytes of code. Some chat and mail apps cut off long links, so the app warns from 8 kB (about 15 kB of code).
- **Recent dots:** the last 50 dots edited in this browser are kept, each with its undo steps and where the cursor was. When storage is full, the oldest go first. The link stays the real copy. New versions keep reading what older ones stored.
- **HTML edits** show at once, but new elements only react after the script has run again, 150 ms later. That resets the dot's state; dots without scripts keep it.
- **Pictures of dots** are their HTML and CSS, rendered small, without scripts. A dot that a script makes shows its code instead.
- **Open result in a new tab** shows only the result, full page, and follows your edits. It needs the editor open in the same browser: its link holds no code, so it cannot be used to show others a full-page fake under this domain. Share dots with Copy link. While that tab is open the dot runs in both, so `alert` and `fetch` happen twice. Opening another dot in the editor leaves it at its last result.
- **Duplicates** are separate dots: Duplicate keeps the original in the recent dots, and Back returns to it.
- **Files:** Open a file, below the dots, (or dropping one on the page) opens it as a new dot; the one before stays in the recent dots. All inline styles and scripts move to the CSS and JS, and scripts then run at the end of the page. Those that cannot move, such as modules with imports, stay in the HTML. Files that the page refers to by a relative path are not loaded.
- **Security:** dots run in an iframe with an opaque origin and cannot reach the app or its storage. Do not add `allow-same-origin` to it.
- **Loops** in the JS stop after one second without a pause. Scripts written into the HTML are not guarded.
- **Browsers:** uses features that became [Baseline](https://web.dev/baseline) up to September 2026 (`ariaNotify`, `field-sizing`, `Uint8Array.toBase64`), without fallbacks.

## How it works

- **The code** is one sheet that scrolls from HTML to CSS to JS. The bar shows where you are, leads to each of them, and to the result alone.
- **A link** from someone else opens on its result. What you change is your own copy. Your own dots open on the code, with the cursor where you left it.
- **Copy link** copies at once, and then offers other ways to share: another app, the result in a new tab, an HTML file, or Markdown.
- **Saving** is silent. The bar only speaks up when there is something to know, such as a link that is too long.
- **On a touch screen** undo, redo and the symbols that code needs are above the on-screen keyboard.

## Dots and search

The logo, or Ctrl K (⌘ K on a Mac), opens the dots. They take the place of the code and the bar; the arrow, Escape or Ctrl K lead back. Their pictures are grey, except for the dot that is open and the one you point at.
The search below them goes through the dots, by title and by code, and all commands. Start with `>` for commands only.
Enter opens or runs the selected one; Ctrl or ⌘ Enter opens a dot in a new tab. Opened again with the keys within 90 seconds, also after switching dots, the search is as you left it. The shortcut does not work while the focus is inside the result, because that is a page of its own.
Below the dots are the theme, which follows your device unless you choose one, and Open a file.

## Accessibility

Editors are labelled native text fields. Tab accepts a suggestion, expands an Emmet abbreviation (HTML and CSS) or indents; press Escape and then Tab to leave an editor.
The first Tab stops on the page are skip links to the three editors and the result.
Suggestions are an ARIA listbox: arrow keys choose, Escape closes. The search works the same way. The dots give the focus back when they close.
The divider moves by dragging or with the arrow keys, Home and End.
Announcements are limited to results you asked for and problems. Light and dark follow the device, or the theme chosen below the dots; high contrast follows the system.
Automated checks (axe, keyboard) run in `npm test`; it has not been tested with real screen readers yet.
