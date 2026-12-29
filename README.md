# dotsixteen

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
| `<iframe sandbox>` as a picture | The recent dots show what they look like, without storing or making images. Their scripts run on a clock of our own, which passes the first 1.5 seconds in a few ms and then stops. Each picture zooms in on what moves, changes or can be pressed, and puts it in the middle |
| `BroadcastChannel` | The full-page result in another tab follows edits, without a server |
OT| View transitions | The result slides over the code, and a new theme opens like an eye, in a few lines and never while typing |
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

A `<dot-sixteen>` on another page loads one file of 14.9 kB, and nothing more until someone clicks into its code: then the suggestions (20.6 kB), and in the JS the worker (3.9 kB) and the types (70.2 kB). Before, each dot loaded 55 kB, see [how it got lighter](docs/research/r0028-embed.md).

## What we tried, and measured against

| Question | Compared | Outcome |
|:--|:--|:--|
| UI framework | None, Solid, Svelte | None: 9 kB less than Solid, and an earlier first paint, see [why](docs/research/r0004-framework.md) |
| Editor | Plain `<textarea>`, MicroLighter, CodeJar, prism-code-editor, CodeMirror 6, Ace, Monaco | [Our own](docs/research/r0001-editors.md), with patterns that began as MicroLighter's: 9 kB against 161 kB for CodeMirror and 710 kB for Monaco, and faster per key |
| Painting colors | CSS custom highlights, spans | Spans: 14 ms per key instead of 24 |
| Undo | The browser's own, ours | Ours: scripted native edits took 3.5 s on 2,000 lines |
| WebAssembly | Brotli in WASM, fflate, lz-string, native deflate | [Native](docs/research/r0003-codec.md): Brotli's links are 6 to 15% shorter, but it costs a 563 kB download |
| Better suggestions | A table of names, the HTML and CSS language servers | The table, made from the servers' own data: 7 kB instead of 274 |
| Types in JS | TypeScript 6 and 7, `@tsrs/wasm`, Tern, our own | Our own, with TypeScript's types packed into a table: 70 kB, with a parser, instead of 13.6 MB, and it nearly always lists the same, see [the research](docs/research/r0008-servers.md#types-in-js) |
| Formatting code | js-beautify, Prettier, oxfmt in WASM | js-beautify: 24 kB instead of 225 or 1,418, and it also takes half-typed code, see [why](docs/research/r0012-formatters.md) |
| Web worker | On and off the main thread | Worker, for all that is slow. The loop guard no longer is |
| Stopping endless loops | acorn, the highlighter, one regular expression, a small scanner | The scanner: under 1 kB instead of 36, and the same loops in 2,554 real files, see [how](docs/research/r0028-embed.md) |
| A custom interface font | Excalifont as a file, inlined, none | [None](docs/research/r0002-font.md): it delayed first paint by 30 to 40 ms |
| Updating the result | New iframe, spare iframe, `innerHTML`, patching in place | Patching for HTML and CSS, a spare iframe for JS: 3 to 10 times faster, see [how](docs/research/r0005-result.md) |

All numbers, methods and caveats, and why things are as they are: [decisions and research](docs/README.md). Speed budgets, modeled on [Zed's](https://github.com/zed-industries/zed/tree/main/tooling/perf), are checked by `npm run perf`, and so is the size of every file of the app.

## Run it

```sh
npm install
npm run dev      # develop; add `-- --host 127.0.0.1` to try logging in
npm run build    # static site in dist/
npm test         # in Chromium
BROWSER=webkit node --test test/embed.test.mjs   # <dot-sixteen> in Safari’s engine, or firefox. First: npx playwright install webkit
npm run fuzz     # only the fuzz tests, see below
npm run perf     # check the performance budgets
npm run inp      # measure how soon each interaction shows
```

`dist/` works on any static host at the root of a domain. Disco deploys pushes to `main` at [main.dotsixteen.de](https://main.dotsixteen.de/), where the dots show the deployed commit hash.

## Versions

[dotsixteen.de](https://dotsixteen.de/) shows the public release version. Use the **Cut release** GitHub workflow to promote a reviewed commit from `main` to Cloudflare. See the [release procedure](docs/decisions/d0073-release.md) and [changelog](CHANGELOG.md).

## Put a dot on another page

`npm run build` also makes `dist/embed`: the `<dot-sixteen>` element, and a page for an `<iframe>`.

```html
<script type="module" src="https://YOUR-HOST/embed/dot-sixteen.js"></script>
<dot-sixteen label="Card">
  <pre data-lang="html">&lt;button>Press&lt;/button></pre>
  <pre data-lang="css">button { color: teal }</pre>
</dot-sixteen>
```

| | |
|:--|:--|
| `src` | A link to a dot, in place of the `<pre>` elements |
| `view` | `split` (as without it), `code` or `result` |
| `label` | What screen readers call it. Give each dot on a page its own |
| `el.dot` | Its title and code. Set it to start with something else |
| `change` | The event after each edit |
| `await el.check('return document.title')` | Runs the body of an async function inside the dot, once that shows the last edit. For feedback, not for grades: a dot can fake the answer |

A dot runs when it comes near view, or when `check()` asks it something; until then it has a Run button. So a page can have many. Printed, those that have not run yet show only their code.

The page sets its height and its colors: `dot-sixteen { --bg: …; --text: … }`, see `packages/dot/src/tokens.css`. Without JavaScript the page shows the `<pre>` elements. The host has to send `Access-Control-Allow-Origin` for `/embed`, as `apps/dotsixteen/public/_headers` does.

**With a content security policy** the element needs `script-src 'unsafe-inline' https://YOUR-HOST; worker-src blob: https://YOUR-HOST`, because a dot inherits the policy of the page. Without `worker-src` only the types in the JS suggestions are missing. Where that is not possible, as in many an LMS, use the page. It only needs to be allowed in a frame:

```html
<iframe title="Card" src="https://YOUR-HOST/embed/?view=split#dot=1…" width="100%" height="500"></iframe>
```

It takes the part after `#` of any dot link.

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
| `apps/dotsixteen/src/core/picture.ts` | The pictures of the dots: runs their scripts, stops them, and finds the part to show. The same could make images for social cards, see [the idea](docs/research/r0024-social.md) |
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
| `apps/dotsixteen/src/core/sharing.ts` | Whether the replay of a dot is shared, see [how](docs/STEPS.md#sharing-replays) |
| `apps/dotsixteen/src/core/dots.ts` | The recent dots and their undo steps, in `localStorage` |
| `packages/dot/src/editor/history.ts` | Undo and redo: one stack per dot, across its editors. What only the app does with the steps is in `app-history.ts` |
| `packages/dot/src/steps.ts` | Packs undo steps small enough for a link, see [how](docs/STEPS.md) |
| `packages/dot/src/saved.ts` | Turns undo steps as the browser keeps them into packed ones, and back |
| `apps/dotsixteen/src/core/layout.ts` | The sheet, the result and the divider |
| `apps/dotsixteen/src/core/swatches.ts`, `apps/dotsixteen/src/core/swatches.css` | The dots before color values |
| `apps/dotsixteen/src/core/knob.ts`, `apps/dotsixteen/src/core/knob.css` | The two knobs, the numbers in dots, and all that moves |
| `apps/dotsixteen/src/core/replay.ts` | The play key: types a dot again from its undo steps, see [how](docs/REPLAY.md) |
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

## Limits

- **A prototype:** tested automatically in Chromium only.
- **Links** hold about 1 MB, which is several megabytes of code. Some chat and mail apps cut off long links, so the app warns from 8 kB (about 15 kB of code).
- **Recent dots:** the last 50 dots edited in this browser are kept, each with its undo steps and where the cursor was. Undo goes back 10,000 steps. When storage is full, the undo steps of the oldest dots go first, and then the dots. The link stays the real copy. New versions keep reading what older ones stored.
- **Dots in an account** are public, and links to them need the server of that account. A dot can have up to 1 MB of code there, not compressed. See [how the account works](docs/ATPROTO.md).
- **HTML edits** show at once, but new elements only react after the script has run again, 150 ms later. That resets the dot's state; dots without scripts keep it.
- **Pictures of dots** show them after their first 1.5 seconds. They cannot load data, so a dot that does shows how it looks without it.
- **Open result in a new tab** shows only the result, full page, and follows your edits. It needs the editor open in the same browser: its link holds no code, so it cannot be used to show others a full-page fake under this domain. Share dots with Copy link. While that tab is open the dot runs in both, so `alert` and `fetch` happen twice. Opening another dot in the editor leaves it at its last result.
- **Offline**, dots that load something from elsewhere, such as a library from a CDN, go without it. Links to a dot in someone's account cannot be opened, unless it is your own and in this browser.
- **Forks** are separate dots: Fork keeps the original in the recent dots, and Back returns to it. A fork begins its own undo steps. The last number in the title counts up, and a title without one gets a 2.
- **Files:** Open a file, below the dots, (or dropping one on the page) opens it as a new dot; the one before stays in the recent dots. All inline styles and scripts move to the CSS and JS, and scripts then run at the end of the page. Those that cannot move, such as a module with imports next to other scripts, stay in the HTML. Files that the page refers to by a relative path are not loaded.
- **Modules:** JS that imports, exports or awaits at the top level runs as a module. As in any module, its functions are then unknown to `onclick="…"` in the HTML.
- **Security:** dots run in an iframe with an opaque origin and cannot reach the app or its storage. Do not add `allow-same-origin` to it. The rest is in [docs/SECURITY.md](docs/SECURITY.md).
- **Storage:** `localStorage` and the like throw an error in dots, see [known issues](docs/KNOWN-ISSUES.md).
- **Loops** in the JS stop after one second without a pause. Scripts written into the HTML are not guarded.
- **Browsers:** we build for [Baseline](https://web.dev/baseline) Newly available: what the current versions of all major browsers have is used without fallbacks (`field-sizing`, `Uint8Array.toBase64`, and `interactive-widget`, which needs Safari 27.3). Only `ariaNotify` has one, because Safari lacks it.

## How it works

- **The code** is one sheet that scrolls from HTML to CSS to JS. The arrow on the divider hides the code, to where it points, and the result has the page to itself. The divider is then a key at the bottom left, “View source”: a click brings the code back. Dragging the divider resizes both; all the way over the code hides that too, and “View source” can be pulled as well. With the keyboard, Enter on the divider does the same, and so does Ctrl U (⌘ U on a Mac) from anywhere but inside the result.
- **The arrow keys** go through the languages as if they were one text: ↓ in the last line leads to the first line of the next language, and from the very bottom back to the top. ↑ does the reverse.
- **Alt ↑ and ↓** move the line, or the selected ones, within their language. With the cursor on a number, a color or a value with options, they turn or list that instead.
- **Ctrl X** (⌘ X on a Mac) with nothing selected cuts the line. Pasted with nothing selected, it goes above the line with the cursor.
- **Ctrl Space** lists suggestions before anything is typed.
- **Long lines** go on in the next row, so the code never scrolls sideways.
- **The time knob** is undo and redo: turn it left or right, or use the arrow keys. A click undoes one step.
- **The play key** next to it types the dot again from its first step, in the code and the result. It changes nothing that is saved: Escape goes back, and turning the knob goes on from the step that is shown. Code that calls `alert` or `fetch` only runs at the end. More in [docs/REPLAY.md](docs/REPLAY.md).
- **Numbers and colors** in the code are underlined. Click one, and it is on a knob at the end of its line, or close to it in a long line: drag that to the right or up, with Shift ten times as fast. Alt ↑ and ↓ do the same for the one at the cursor. In CSS, a color like `#abc` goes around the color wheel, or gets lighter and darker if it is gray. Its knob has a ring of dots with the colors to come. The knob goes when the cursor leaves the value. It stays where it is while it turns, until a longer value needs the room; at the edge it goes below the line. One like `pink` becomes the next named color, in the order of the wheel. A whole turn is one step to undo, and so are several of the same value with less than a second between them.
- **Colors** in CSS, also in a `style` of the HTML, have a dot in their color before them.
- **Values with options**, such as `flex` in `display: flex` or `email` in `type="email"`, have a thinner line. A click, or Alt ↑ or ↓ at the cursor, lists the options; the arrow keys, with Alt or without, try them out in the result, and Escape or undo takes that back. Typing the first letters finds one. Only where the value is that one word: not in shorthands such as `border: 1px solid`.
- **Errors** of the dot are in the heading of their language, 500 ms after the last key, and the number of the line is marked. Only the first one, as the others often follow from it. A click goes there and shows the whole message. It goes as soon as its line is edited. Errors in scripts of the HTML have no line number.
- **The result** reaches the edges of the window. Shown alone, it has the page to itself. The browser's own bars, where they take a color from the page, get the color of the app.
- **A link** from someone else opens on its result. At its bottom are only the logo, which opens the dots, and “View source” beside it, which brings the code. If its replay is shared, there is also “Replay”. With your own dots there is no logo, and “Replay” is there as soon as there is something to replay. What you change is your own copy. Your own dots open on the code, with the cursor where you left it.
- **Format code**, in the search, tidies up HTML, CSS and JS, as one step to undo. Ctrl S (⌘ S on a Mac) does it at once; dots save themselves, so the key is free. Only indentation, spaces and line breaks change; quotes, semicolons and long lines stay as you wrote them. In HTML, a line break between two elements can show as a gap if CSS puts them side by side.
- **Copy link** copies at once. What follows has a switch, “Share replay”: with it the undo steps of this dot go along, and others can replay it. **They also show what you deleted**, so it is off at first. Each dot remembers it. The first edit of someone else's dot begins steps of one's own. More in [docs/STEPS.md](docs/STEPS.md). From 2,000 characters on (60 to 100 lines of code) it says that some chats may not take the link. It then offers other ways to share: another app, the result in a new tab, an HTML file, or Markdown.
- **Log in with AT Protocol**, below the dots, keeps all dots in your own account, such as the one you have with Bluesky. You find them on every device, and Copy link gives a short link that always shows the dot as it is now. **All your dots are public then.** Without it, they stay in your browser as before.
- **readme.md** is for notes about the dot, in Markdown. It is saved in the link and in files, there as a comment in the head, but it is not part of the page, and it is not rendered. Copy as Markdown puts it above the code.
- **Without a connection** all works as with one, from the second after the first visit on: the app is kept in the browser, and so are the dots. When a new version has downloaded, **Update** beside the version installs it and reloads the tab. If all tabs close, the update shows the next time the app opens. With an account, edits go there once you are back online. Browsers can also install it, with an icon and a window of its own.
- **Saving** is silent. The display only speaks up when there is something to know, such as a link that is too long. Beside the title are the lines of code, where there is room.
- **On a touch screen** the time knob and the symbols that the language needs are above the on-screen keyboard. They show while an editor has the focus, as many as fit at the size of an iPhone's own keys. On a phone, suggestions take the place of the symbols. A tap on a number or a color opens its knob and not the keyboard. The keyboard does not change how code and result are arranged.

## Dots and search

The logo, or Ctrl K (⌘ K on a Mac), opens the dots over the code, and in a tall window over the result too. The page behind them stays as it is, and so does the line with the controls. The cross in place of the logo, Escape, Ctrl K or a click outside lead back.
Each dot is a row with its picture, its title, when it was last edited and its lines of code (HTML, CSS and JS, without blank lines), the same before a search as in its results. The one that is open says so.
Above them are New dot and the three commands used last.
Delete, below its title, deletes a dot, and Undo in its place brings it back, with its undo steps, until the dots are closed. Deleting the dot that is open leads to a new one; Back returns to it, because its link is still in the history of the tab.
The search goes through the dots, by title and by code, and all commands. Start with `>` for commands only.
Enter opens or runs the selected one; Ctrl or ⌘ Enter opens a dot in a new tab. Opened again with the keys within 90 seconds, also after switching dots, the search is as you left it. The shortcut does not work while the focus is inside the result, because that is a page of its own.
Below the dots are the theme, which follows your device unless you choose one, and Open a file.

## Keyboard shortcuts

“Keyboard shortcuts”, in the search and below the dots, lists them in the app. A switch there turns off all but the last five, in all dots: a screen reader, the browser or the system may need the same keys, and then gets them. The logo opens the search either way.

| Windows, Linux | Mac | |
|:--|:--|:--|
| Ctrl K | ⌘ K | Dots and search |
| Ctrl U | ⌘ U | View or hide source |
| Ctrl S | ⌘ S | Format code |
| Ctrl / or Ctrl # | ⌘ / or ⌘ # | Comment lines |
| Ctrl X | ⌘ X | Cut the line, with nothing selected |
| Alt ↑ ↓ | Alt ↑ ↓ | Move lines, or on a value turn it or list its options. Shift turns by ten steps |
| Ctrl Space | Ctrl Space | Suggestions |
| Ctrl Enter | ⌘ Enter | In the search: open a dot in a new tab |
| Ctrl Z | ⌘ Z | Undo |
| Shift Ctrl Z or Ctrl Y | ⇧ ⌘ Z or Ctrl Y | Redo |
| Tab or Enter | Tab or Enter | Take a suggestion |
| Tab | Tab | Expand an abbreviation or indent |
| Shift Tab | Shift Tab | Outdent |
| Escape, then Tab | Escape, then Tab | Leave an editor |

## Accessibility

**By keyboard.** Tab and Enter accept a suggestion; Escape closes the list, and then Enter starts a new line. Tab also expands an Emmet abbreviation (HTML and CSS) or indents; press Escape and then Tab to leave an editor. The heading of the editor shows this while Tab indents; screen readers are told, also when Tab is about to leave. An editor that is reached with Tab has a ring, and Tab goes on to the next until something is typed.
The knobs turn with the arrow keys. Alt ↑ and ↓ turn the number or color at the cursor, or list the options of a value. Add Shift to turn by ten steps. Anywhere else, Alt ↑ and ↓ move the line. On a knob, Enter or Escape goes back to the code and keeps the value. While the cursor is on a value, the heading of the editor shows the shortcut, in place of the way out.
The first Tab stops on the page are skip links to the editor, the result and the menu. Suggestions are an ARIA listbox: arrow keys choose, Escape closes. The search works the same way.
The divider moves with the arrow keys, Home and End. The dots and what follows on Copy link are modal dialogs: Tab stays inside, and the focus goes back to where it was when they close.

**By screen reader.** Editors are labelled native text fields. The app speaks (`ariaNotify`) when:

| When | Because |
|:--|:--|
| An action has a result that is not where the focus is: copied, saved, forked, resized by a command | Others see it in the page |
| A key changed the text: a suggestion, Emmet, commenting, a closing tag, formatting, undo (with what changed) | Screen readers only read out what is typed |
| A key did nothing, or Tab changed its meaning | Silence sounds like a broken key, or a trap |
| Something went wrong: an error in the code, a dot is too large to save | Once, not after every pause in typing, and again when it is over |
| The search has settled: how many results | The list gets shorter without a word |

It stays silent about indenting, about autosave, about every update of the result, and where a control says it itself.

**By voice.** Names contain what is visible, and are unique. Everything works with a plain click. One on the divider, which is named for what it does, gives the result all the room, and another brings the code back; sizes in between need dragging or the arrow keys.

**Zoomed in and high contrast.** Works in a window of 320 by 256 pixels, which is 1280 by 1024 at 400%. Light and dark follow the system, or the theme chosen below the dots; high contrast and more contrast follow the system.

`npm test` checks all this. Every test of the app ends with a check by axe; `test/a11y.test.mjs` opens every view in seven modes, and walks through the keyboard flows, where after each key the focus must be visible, marked and named.
It checks what screen readers and voice control are given, not what they make of it: **it has not been tested with real ones yet.**

## License

[MIT](LICENSE). The code of others that goes into the build is listed in `dist/licenses.txt`.
