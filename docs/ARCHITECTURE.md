# Architecture and performance

**A research prototype: what could a browser-first code editor look like, built with modern web techniques?**

Most web editors bring their own text engine, compression, dialogs and layout, from a time when browsers had none.
This one asks how far the platform itself gets us today, and measures every step.
It is a small HTML/CSS/JS playground: one sheet with the code and a README, the live result, and one thin line of controls. In a wide window the two are side by side, in a tall one the result is on top.
A "dot" is stored in its own link, so there is no server and no account. Those who want can keep their dots in an account of their own on AT Protocol, the one they have with Bluesky for example.

The whole app is one 22 kB page (gzipped). On a CPU slowed down 4x and simulated 4G it paints in about 0.13 s, the result is there after 0.24, and typing costs about 27 ms per key.

## The building blocks that make it fast

| Building block | What it gives us |
|:--|:--|
| A native `<textarea>` over highlighted lines | Editing, touch, IME and screen reader support for free; our editor code only paints |
| Only visible lines in the DOM, only changed lines rewritten | Typing stays quick in long code: 27 ms per key in a small dot, 65 in one of 50 KB |
| A tokenizer that resumes at the changed line | 76 to 56 ms per key in a 50 KB dot |
| JS and CSS inlined in the page | One request instead of a chain: first paint 17% sooner |
| The script last in the page | The page shows while the script is still on its way: first paint 38% sooner |
| `CompressionStream` and `Uint8Array.toBase64` | Dots fit in links without a compression library |
| A web worker | Compressing, formatting and finding out types never block typing |
| A sandboxed, double-buffered `<iframe>` | Isolation, and no white flash when the result reloads |
| HTML and CSS edits patched into the running page | They show in about one frame (9 to 17 ms) at full CPU speed; HTML used to take 166 ms |
| A spare iframe, ready before it is needed | JS edits show in about 55 ms, down from 166 |
| The spare iframe loads the libraries of the dot ahead of time | With a library from a CDN, JS edits show in about 65 ms, down from 210 to 265, see [r0046](research/r0046-libraries.md) |
| `<iframe sandbox>` as a picture | The recent dots show what they look like, without storing or making images. Their scripts run on a clock of our own, which passes the first 1.5 seconds in a few ms and then stops. Each picture zooms in on what moves, changes or can be pressed, and puts it in the middle |
| `BroadcastChannel` | The full-page result in another tab follows edits, without a server |
| View transitions | The result slides over the code, and a new theme opens like an eye, in a few lines and never while typing |
| Scroll-driven animations | The line below a heading shows how far that language is read. No scroll listener |
| `@starting-style`, `linear()` | All that springs is CSS. It loads a second after the start, and nothing moves for people who prefer that |
| Anchor positioning | Suggestions stick to their word, the cable to its number and the share menu to its key, while the code scrolls |
| `<dialog>`, `popover`, subgrid, container queries, `field-sizing`, `ariaNotify`, CSS nesting, `light-dark()` | Things that used to need libraries or a lot of code |

## What loads when

```text
Gzipped. One █ is 2 kB.

AT THE START
│
└─ index.html            22.0 kB  ███████████       the only request at the start; its first 4.5 kB paint
   ├─ the editors           ~4.7  typing, keys, undo and redo
   ├─ highlighting          ~2.6  one pattern for each language
   ├─ the page              ~3.6  layout, divider, bar, commands
   ├─ saving                ~3.6  the link, the recent dots, the session
   ├─ CSS                   ~2.8
   ├─ the result            ~3.1  runner, preview, patching, the loop guard
   └─ markup, the rest      ~1.4

BY ITSELF, ONCE THE PAGE STANDS
│
├─ after 0.5 s
│  └─ worker              3.9 kB  ██                packs links and undo steps
│
├─ after 1 s
│  ├─ palette            29.5 kB  ██████████████▋
│  │  ├─ dots and search    ~7.4
│  │  ├─ pictures of dots   ~3.1
│  │  ├─ CSS, the rest      ~6.2  also all that moves
│  │  ├─ knobs              ~4.1  with the names of colors
│  │  ├─ files              ~2.1  HTML and Markdown, in and out
│  │  ├─ replay             ~1.8
│  │  ├─ lists of options   ~1.9
│  │  ├─ errors             ~1.3
│  │  └─ touch keys, format ~1.2  the command; the formatter is below
│  ├─ list                7.8 kB  ███▉              names and values of HTML and CSS
│  └─ sharing             0.8 kB  ▍
│
└─ after 1 s, if signed in, or on login
   ├─ account            11.7 kB  █████▊
   │  ├─ OAuth              ~6.0  @atcute/oauth-browser-client
   │  ├─ login and menu     ~3.1
   │  └─ sync               ~2.2
   └─ at                  1.7 kB  ▊                 reads records of AT Protocol

WHEN IT IS NEEDED
│
├─ an editor has the focus, but not in the first second
│  └─ complete           13.4 kB  ██████▋           needs list, see above
│     ├─ Emmet             ~10    our own, with the abbreviations of Emmet
│     └─ suggestions        ~3.6  and arrow keys from editor to editor
├─ the JS editor has the focus
│  └─ types              70.2 kB  ███████████████████████████████████
│     ├─ acorn             ~35    parses JS
│     ├─ table             ~25    the browser's types, from TypeScript
│     └─ engine            ~11    finds out what a value is
├─ the JS has an object that few dots use, such as WebGL
│  └─ types-rare         21.4 kB  ██████████▋       the rest of the table
├─ Ctrl/⌘ S
│  └─ format             24.5 kB  ████████████▎     js-beautify
├─ a link to a published dot
│  └─ at                  1.7 kB  ▊                 as above
└─ the result in a tab of its own
   └─ follow              1.0 kB  ▌
```

With a mouse, a new dot starts with the focus in the HTML editor, so there `complete` comes after 1 s too. On the first visit the service worker starts after that second and fetches all of these files for use without a connection, about 208 kB. Later visits take them from there.

Measured for version 0.30.0, `palette` again on 2026-12-28. The files are exact, what is in them (~) is roughly their share.

A `<dot-sixteen>` on another page loads one file of 14.9 kB, and nothing more until someone clicks into its code: then the suggestions (20.6 kB), and in the JS the worker (3.9 kB) and the types (70.2 kB). Before, each dot loaded 55 kB, see [how it got lighter](research/r0028-embed.md).

## What we tried, and measured against

| Question | Compared | Outcome |
|:--|:--|:--|
| UI framework | None, Solid, Svelte | None: 9 kB less than Solid, and an earlier first paint, see [why](research/r0004-framework.md) |
| Editor | Plain `<textarea>`, MicroLighter, CodeJar, prism-code-editor, CodeMirror 6, Ace, Monaco | [Our own](research/r0001-editors.md), with patterns that began as MicroLighter's: 9 kB against 161 kB for CodeMirror and 710 kB for Monaco, and faster per key |
| Painting colors | CSS custom highlights, spans | Spans: 14 ms per key instead of 24 |
| Undo | The browser's own, ours | Ours: scripted native edits took 3.5 s on 2,000 lines |
| WebAssembly | Brotli in WASM, fflate, lz-string, native deflate | [Native](research/r0003-codec.md): Brotli's links are 6 to 15% shorter, but it costs a 563 kB download |
| Better suggestions | A table of names, the HTML and CSS language servers | The table, made from the servers' own data: 7 kB instead of 274 |
| Types in JS | TypeScript 6 and 7, `@tsrs/wasm`, Tern, our own | Our own, with TypeScript's types packed into a table: 70 kB, with a parser, instead of 13.6 MB, and it nearly always lists the same, see [the research](research/r0008-servers.md#types-in-js) |
| Formatting code | js-beautify, Prettier, oxfmt in WASM | js-beautify: 24 kB instead of 225 or 1,418, and it also takes half-typed code, see [why](research/r0012-formatters.md) |
| Web worker | On and off the main thread | Worker, for all that is slow. The loop guard no longer is |
| Stopping endless loops | acorn, the highlighter, one regular expression, a small scanner | The scanner: under 1 kB instead of 36, and the same loops in 2,554 real files, see [how](research/r0028-embed.md) |
| A custom interface font | Excalifont as a file, inlined, none | [None](research/r0002-font.md): it delayed first paint by 30 to 40 ms |
| Updating the result | New iframe, spare iframe, `innerHTML`, patching in place | Patching for HTML and CSS, a spare iframe for JS: 3 to 10 times faster, see [how](research/r0005-result.md) |

All numbers, methods and caveats, and why things are as they are: [decisions and research](README.md). Speed budgets, modeled on [Zed's](https://github.com/zed-industries/zed/tree/main/tooling/perf), are checked by `npm run perf`, and so is the size of every file of the app.

## Where things are

| Where | What |
|:--|:--|
| `packages/dot` | What other pages can use: running a dot, the editor, and `<dot-sixteen>`, which is both. Knows nothing about links in the address bar, saving, or the app |
| `packages/dot/src/dot-sixteen.ts` | The `<dot-sixteen>` element |
| `packages/dot/src/runner.ts` | What an edit does to the result: patch it or run it again, and when |
| `apps/dotsixteen` | The app, which uses the package from source |
| `apps/dotsixteen/embed` | The page for an `<iframe>` |
| `packages/dot/src/editor` | The code editor: a native `<textarea>` with highlighted lines painted below it |
| `packages/dot/src/editor/complete.ts` | Suggestions and [Emmet](https://docs.emmet.io) on Tab; loads when an editor is first focused. Emmet itself is in `emmet.ts`, and its table of abbreviations is made by `packages/dot/build/abbreviations.ts` |
| `packages/dot/src/editor/languages.ts` | What gets which color in each language |
| `packages/dot/src/editor/arrows.ts` | The arrow keys lead from one editor to the next; loads when an editor is first focused |
| `packages/dot/src/types` | What an object in the JS has, for the suggestions. Its table of the browser's types is made by `packages/dot/build/types.ts` |
| `apps/dotsixteen/src/core/palette.ts` | The dots and the search; `commands.ts` opens them |
| `apps/dotsixteen/src/core/copied.ts` | What follows on Copy link |
| `apps/dotsixteen/src/core/picture.ts` | The pictures of the dots: runs their scripts, stops them, and finds the part to show. The same could make images for social cards, see [the idea](research/r0024-social.md) |
| `apps/dotsixteen/src/core/session.ts` | Saving, copies, and moving between dots |
| `packages/dot/src/preview.ts` | The sandboxed result: double buffered, with a spare frame |
| `packages/dot/src/bridge.ts` | What runs first inside each dot: applies edits, reports errors, stops endless loops |
| `apps/dotsixteen/src/core/errors.ts`, `packages/dot/src/fault.ts` | Errors of the dot: showing them, and finding their line |
| `apps/dotsixteen/src/core/mirror.ts`, `apps/dotsixteen/src/core/follow.ts` | The result in a tab of its own: how the editor sends the dot, and the tab that shows it |
| `apps/dotsixteen/src/core/tint.ts` | Gives the browser's bars the color of the app; in a preview tab `follow.ts` gives them the background of the dot |
| `packages/dot/src/patch.ts` | Applies HTML edits to the running page |
| `packages/dot/src/worker.ts` | Off the main thread: packing the link, finding out types, and formatting |
| `packages/dot/src/loops.ts`, `packages/dot/src/module.ts` | Stopping endless loops, and having the browser say whether code parses |
| `packages/dot/src/format.ts`, `apps/dotsixteen/src/core/formatting.ts` | Format code: the work, in the worker, and the command and key for it |
| `apps/dotsixteen/src/core/store.ts` | Loading and saving |
| `apps/dotsixteen/src/core/account.ts`, `apps/dotsixteen/src/core/sync.ts`, `apps/dotsixteen/src/core/at.ts` | The account on AT Protocol: logging in and when to sync, how to sync, and reading records. `lexicons/dot.json` says what a record holds, `apps/dotsixteen/src/core/site.ts` where the app is |
| `apps/dotsixteen/src/sw.ts`, `apps/dotsixteen/src/core/offline.ts` | The service worker, which keeps the app for use without a connection, and what starts it. The build tells it the files, see `vite.config.ts` |
| `packages/dot/src/file.ts` | Dots as HTML files and as Markdown |
| `apps/dotsixteen/src/core/sharing.ts` | Whether the replay of a dot is shared, see [how](STEPS.md#sharing-replays) |
| `apps/dotsixteen/src/core/dots.ts` | The recent dots and their undo steps, in `localStorage` |
| `packages/dot/src/editor/history.ts` | Undo and redo: one stack per dot, across its editors. What only the app does with the steps is in `app-history.ts` |
| `packages/dot/src/steps.ts` | Packs undo steps small enough for a link, see [how](STEPS.md) |
| `packages/dot/src/saved.ts` | Turns undo steps as the browser keeps them into packed ones, and back |
| `apps/dotsixteen/src/core/layout.ts` | The sheet, the result and the divider |
| `apps/dotsixteen/src/core/knob.ts`, `apps/dotsixteen/src/core/knob.css` | The two knobs, the numbers in dots, and all that moves |
| `apps/dotsixteen/src/core/replay.ts` | The play key: types a dot again from its undo steps, see [how](REPLAY.md) |
| `apps/dotsixteen/src/core/options.ts` | The lists of options for values in CSS and HTML |
| `apps/dotsixteen/src/core/shortcuts.ts` | The list of keyboard shortcuts, and the switch that turns them off |
| `apps/dotsixteen/src/core/keyboard.ts` | The symbols above an on-screen keyboard |
| `apps/dotsixteen/index.html`, `apps/dotsixteen/src/app.ts` | The page around the editors and the result: its markup, and what connects it |

## Fuzz tests

`npm test` also runs random cases against rules that must always hold, with a fixed seed and in a few seconds:

| Test | Rules |
|:--|:--|
| `test/fuzz-editor.test.mjs` | Undoing everything restores the start, redoing it the end; edits leave the rest alone; what is painted is the text |
| `test/fuzz-session.test.mjs` | In any order of edits, slow saves, forks, Back and reloads, the link, the recent dots and the preview tabs end up with what was typed. Runs in a simulated browser, `test/browser-sim.mjs` |
| `test/fuzz-dots.test.mjs` | The recent dots match a simple list, also when storage is full or refuses to write |
| `test/fuzz-file.test.mjs` | Loading an HTML file loses no text; saving a dot and loading it again keeps its meaning |
| `test/fuzz-format.test.mjs` | Formatting any piece of code changes only whitespace, and the cursor stays at its character |
| `test/fuzz-loops.test.mjs` | Code with the loop guard behaves the same, and the guard runs once per round |
| `test/fuzz-types.test.mjs` | At every dot, in whatever half-written code, the question for its type gets an answer, and soon |
| `test/emmet.test.mjs` | Our abbreviations expand to the same as those of the real Emmet, but for a few listed differences |
| `test/fuzz-steps.test.mjs` | Packed undo steps come back the same; those that were cut off or belong to another text are refused |

Search longer, with other cases, for example before a release:

```sh
SEED=random ITERATIONS=5000 npm run fuzz
```

A failure prints the smallest case it found and the command that replays it (`SEED=<seed>:<path> …`). Turn a real bug into an ordinary test, like those at the end of `test/fuzz-session.test.mjs`.
`SEED` and `ITERATIONS` also work for the random tests in `test/patch.test.mjs` and `test/editor.test.mjs`.

## Versions and deployment

`dist/` works on any static host at the root of a domain. Disco deploys pushes to `main` at [main.dotsixteen.de](https://main.dotsixteen.de/), where the dots show the deployed commit hash.

[dotsixteen.de](https://dotsixteen.de/) shows the public release version. Use the **Cut release** GitHub workflow to promote a reviewed commit from `main` to Cloudflare. See the [release procedure](decisions/d0051-lean-release.md) and [GitHub Releases](https://github.com/fgeierst/dotsixteen/releases).
