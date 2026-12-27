# Performance

All numbers: Chromium 159, CPU slowed down 4x, 4G (60 ms, 9 Mbit/s) where loading is involved. Medians.
They are for comparing options on one machine, not promises for others. Lower is better everywhere.

## How we keep it fast

Modeled on Zed's [`tooling/perf`](https://github.com/zed-industries/zed/tree/main/tooling/perf):

| Zed | Here |
|:--|:--|
| Tests marked `#[perf]` with an importance | Every metric in `bench/perf.mjs` is `critical` or `important` |
| Runs repeat until they pass a noise floor | Many rounds, a warm-up, and a 95% interval; a change inside it is "noise" |
| `perf-compare` of two runs | Two builds in one run, interleaved, so machine drift cancels out |
| Regressions "shouldn't be accepted without good reason" | `node bench/perf.mjs <new> <old> --gate` fails if a critical metric is 5% worse (important: 10%) and clear of the noise |
| `warn_if_gt` around slow code | A console warning for any real interaction over 100 ms (`packages/dot/src/slow.ts`) |

`npm run perf` checks absolute budgets. Comparing a build with itself reports "noise" on every row, as it should.

## Interaction to Next Paint

`npm run inp` plays a session in Chromium with real input, 31 steps from typing to a replay, and reads what [INP](https://web.dev/articles/inp) is made of. With `--phone` on a small touch screen, with `--blame` it says what took the time, and with two builds it compares them. Up to 200 ms counts as good.

| December 2026, median of 5 rounds | Before | Now |
|:--|--:|--:|
| The slowest interaction in a small dot | 56 ms | 56 ms |
| Enter, 50 KB dot | 184 ms | **80 ms** |
| Undo by key, 50 KB dot | 176 ms | **72 ms** |
| The dots, from the first tap on the logo until they show | 147 ms | **88 ms** |
| **INP of the session** | **184 ms** | **80 ms** |

INP ends with the next frame, also if that does not show yet what was asked for: it gave the dots 16 ms, because they come after an `import()`. So for such steps the benchmark also measures until it shows. At first it took dots that were still faded out as shown, so the 147 and 88 ms above are about 100 too low. They no longer fade, see [perceived speed](#perceived-speed).

What we tried, one at a time:

- **Short edits are typed by the browser** (`packages/dot/src/editor/splice.ts`), with `execCommand`. After `setRangeText()` Chrome lays out all of the text again. The result is compared with what it should be, because browsers have their own ideas: Chrome deletes only whole emoji. The fuzz test found that.
- **The height of an editor is set directly.** It was a custom property, which all of the text inherited, so each new line gave 8,000 nodes a new style.
- **How old a dot is, without `Intl.RelativeTimeFormat`.** Its first use took about 45 ms. Keeping the formatter did not help, because it is the first one that is slow.
- **The play key does not move when the first edit makes it available**, and no `:has()` looks for the language you type in. Together they cost 19 style updates and 34 paints in the first 16 key presses.
- **Not kept: adding the styles of the dots ahead of time.** -5%, but between -14 and +7%, so noise.

What is left is mostly the browser's own work.

## UI framework: none

Since the end of December 2026 the page around the editors and the result is plain: its markup is in `index.html`, and `app.ts` connects it.
After the start only a few texts and attributes in it change. The editors, the dots drawer and all else never used a framework.

33 rounds of startup, against the last version with Solid and before [what is left out](#what-is-left-out-of-the-startup). Of the 13.9 kB, 9 are Solid itself.

| | With Solid | Without | |
|:--|--:|--:|:--|
| Startup bytes (gz) | 36.4 kB | 22.4 kB | -38% |
| First paint | 284 ms | 252 ms | -11% (-14 to -9%) |
| Editors ready | 293 ms | 262 ms | -11% (-13 to -8%) |
| Startup main thread | 249 ms | 223 ms | -10% (-14 to -8%) |

The price: whoever changes a value has to call what shows it, such as `showTitle()`. A framework is worth another look if this page gets lists or parts that come and go.

### Before that: Solid or Svelte

The UI was written in both, with the same DOM and the same core, until December 2026. The last comparison: 146 rounds of startup, 15 of editing, 26 for the title, drawer and memory.

| | Solid 2.0.6 | Svelte 5.63 | Svelte against Solid |
|:--|--:|--:|:--|
| Startup bytes (gz) | 31.8 kB | 37.1 kB | +17% |
| First paint | 364 ms | 368 ms | noise |
| Editors ready | 383 ms | 395 ms | noise |
| Startup main thread | 348 ms | 363 ms | noise |
| Typing in an editor, per key | 38.9 ms | 36.7 ms | noise |
| Typing in the title, per key | 15.1 ms | 14.6 ms | noise |
| CSS edit to result | 31 ms | 32 ms | noise |
| HTML edit to result | 35 ms | 35 ms | noise |
| JS edit to result | 87 ms | 83 ms | noise |
| Opening the drawer with 50 dots, first time | 103 ms | 114 ms | noise |
| Reopening the drawer | 38.6 ms | 32.0 ms | -17% (-29 to -7%) |
| JS memory | 2.09 MB | 2.19 MB | +5% |

Typing is a tie because the editor, not the framework, does that work. For an app of this size the choice is not a performance decision:
size was the only difference that mattered, and not worth writing every change to the UI twice. An older, smaller version of the app painted 6% later with Svelte; that is now within the noise.

## Editor: our own

Three editors on a page (`cd bench/editors && npm install && npm run bench`). Main-thread time per key press, by document size:

| | Transfer (gz) | Ready | 1 KB | 10 KB | 50 KB |
|:--|--:|--:|--:|--:|--:|
| `<textarea>`, the floor | 1.7 kB | 234 ms | 10 ms | 19 ms | 38 ms |
| **`packages/dot/src/editor`** | **8.8 kB** | **290 ms** | **17 ms** | **20 ms** | **31 ms** |
| MicroLighter on `contenteditable` | 10 kB | 245 ms | 32 ms | 184 ms | 1046 ms |
| CodeJar + Prism | 12 kB | 314 ms | 37 ms | 227 ms | 1008 ms |
| prism-code-editor | 13 kB | 340 ms | 18 ms | 62 ms | 257 ms |
| CodeMirror 6 | 161 kB | 697 ms | 34 ms | 41 ms | 38 ms |
| Ace | 158 kB | 822 ms | 33 ms | 42 ms | 44 ms |
| Monaco, without language services | 710 kB | 1583 ms | 41 ms | 44 ms | 53 ms |

The typing numbers from CodeJar down come from an earlier run of the same benchmark, except CodeMirror's at 50 KB.
MicroLighter does not include line numbers or key handling, and is not meant as an editor.

What made the difference:

- **Only the visible lines are in the DOM**, and a key press rewrites only lines that changed.
- **Spans instead of CSS custom highlights.** With the highlight API every change repainted all lines it touched: 24 ms per key instead of 14 at 1 KB, in the same editor.
- **Own undo history.** Chrome splits native undo into single characters when other DOM changes while typing, and its scripted `insertText` takes 3.5 s for 2,000 lines.

- **Highlighting resumes at the changed line**, stops where the result is the same as before, and does not look below what is shown. In the app with a 50 KB dot this took typing from 76 to 56 ms per key.

The table predates that last change and completion. The patterns that say what gets which color began as MicroLighter's TextMate grammars. Now each language is one regular expression (`languages.ts`), which is smaller and takes less time per key.

### Completion and Emmet

About 21 kB (gz), half of it Emmet, in a chunk that loads when an editor is first focused, so startup pays under 1 kB.
CSS properties and the members of JS objects come from the browser itself (`CSS.supports`, the prototypes of DOM classes), and other names from the words in the dot.
No browser API lists the rest: attributes and their values, CSS values, pseudo-classes and at-rules. For those the build makes a table of 7 kB (`packages/dot/build/plugins.ts`). The words that CSS properties can have are one list, and the browser says which of them fit.

| | With | Without | |
|:--|--:|--:|:--|
| Typing, per key | 26.9 ms | 25.8 ms | noise |
| Typing latency, p95 | 32.8 ms | 28.6 ms | slower by 0.5 to 20% |
| Typing, 50 KB dot | 63.4 ms | 63.9 ms | noise |

Measured before the table. With it, `bench/perf.mjs` reports noise on every timing against the version without. Collecting the names, once per word, takes 6 to 7 ms; it was 1 ms in CSS and up to 7 ms in HTML and JS.

The price of our own editor is about 1,000 lines, 330 of them completion, that we maintain, and 800 more for the types in JS. If we ever need multiple cursors, folding or search within the editor, CodeMirror 6 is the one to switch to; `createEditor()` is the only place to change.

## Language servers: only their data

What VS Code uses for HTML, CSS and JS also runs in a browser (`npm run build`, then `cd bench/language-servers && npm install && npm run bench`; compressing the WebAssembly takes two minutes, once). Each in its own worker:

| | Download (gz) | First suggestion | Later visits | Per suggestion, 10 KB | Memory |
|:--|--:|--:|--:|--:|--:|
| **The table, in `complete.ts`** | **7 kB** | | | | |
| HTML and CSS services | 274 kB | 0.28 s | 0.06 s | 2 ms HTML, 19 ms CSS | 39 MB |
| TypeScript 6 | 1,113 kB | 1.2 s | 0.37 s | 32 ms | 99 MB |
| TypeScript 7, WebAssembly | 13,630 kB | 10.3 s | 1.0 s | 67 ms | 158 MB |

First suggestions are with Brotli and a processor at full speed, because Chromium does not slow down workers. For the same reason, the time per suggestion was taken on the main thread.

In 17 cases picked by hand, how often the expected name is among the first eight:

| | HTML, of 4 | CSS, of 6 | JS, of 7 | |
|:--|--:|--:|--:|--:|
| Before the table | 2 | 2 | 4 | 8 |
| **With it** | **4** | **6** | **7** | **17** |
| Language servers | 4 | 5 | 5 | 14 |

The cases also guided the work on `complete.ts`, so they show what is covered, not how good it is in general. The servers miss names from the other two editors, such as a class in the HTML.
They would add descriptions and checking for errors. The research behind this, with other editors and the next steps: [LANGUAGE-SERVERS.md](LANGUAGE-SERVERS.md).

## Types in JS: our own

After a dot, the JS editor lists what the object has. TypeScript can do that too, but its smallest official download is 1.1 MB. Ours knows only what suggestions need: `packages/dot/src/types/engine.ts` follows values through the code, and the build packs TypeScript's own descriptions of the browser from 3 MB into a table.

| | Download (gz) | Memory | Knows the type, of 132 that TypeScript 7 knows | Per suggestion |
|:--|--:|--:|--:|--:|
| **`packages/dot/src/types`, in the worker** | **70 kB** | **17 MB** | **132** | **0.6 ms** |
| TypeScript 6 | 1,113 kB | 99 MB | | 10 ms |
| TypeScript 7, WebAssembly | 13,630 kB | 158 MB | 132 | 19 ms |

The 70 kB include acorn, the parser. Another 21 kB, about what few dots use, such as WebGL, only load when an answer needs them. It loads when the JS editor is first focused, and the startup stays the same: 82 rounds of `bench/perf.mjs` found no difference to the version before. The question goes to the worker at the dot, so the answer is usually there at the first letter.

`node bench/types/run.mjs` compares it with TypeScript 7. How the others were measured, and what ours cannot do: [LANGUAGE-SERVERS.md](LANGUAGE-SERVERS.md#types-in-js).

## Formatting: js-beautify

Measured in Chromium with the CPU slowed down 4x, from localhost. Each of them formats HTML, CSS and JS.

| | Download (gz) | Load | A small JS dot, warm | 50 KB of JS, first run | Half-typed code |
|:--|--:|--:|--:|--:|:--|
| **js-beautify 2.0** | **24 kB** | **23 ms** | **1 to 4 ms** | **83 ms** | **Formats it** |
| Prettier 3.10 | 225 kB | 109 ms | 10 to 23 ms | 500 ms | Refuses |
| `@wasm-fmt`: oxfmt's JS formatter, Malva, markup_fmt | 1,418 kB | 126 ms | not measured | not measured | Refuses (JS not tested) |

oxfmt itself has no build for browsers. Prettier makes code more uniform: it also rewrites quotes and semicolons, and wraps long lines.
js-beautify only moves whitespace. We check that after every run, and find the cursor again by it.
In rare cases it would lose something, such as the comment in ``a/* b */`c` ``. Then we leave the code as it is, and say so.
Its option to keep short blocks on one line (`preserve-inline`) is off: with nested blocks it breaks lines in odd places, and a second run changes them again.

It loads in the worker, the first time that something is formatted.

## WebAssembly: no

Candidates were the dot's link compression (`bench/codec`). Brotli makes links 6 to 15% shorter, but has to load before a dot can open.

| | Download (gz) | Load | Link, 20 KB dot | Encode | Decode |
|:--|--:|--:|--:|--:|--:|
| **Native `CompressionStream`** | **0** | **1 ms** | **9.1 kB** | **4.7 ms** | **2.6 ms** |
| fflate (JS) | 4.3 kB | 84 ms | 9.4 kB | 3.9 ms | 1.6 ms |
| lz-string (JS) | 1.6 kB | 72 ms | 13.3 kB | 10.8 ms | 3.3 ms |
| Brotli (WASM), quality 5 | 563 kB | 685 ms | 8.8 kB | 14.8 ms | 1.4 ms |
| Brotli (WASM), quality 11 | 563 kB | 689 ms | 7.8 kB | 192 ms | 1.4 ms |

## Web worker: yes

It packs the link and the undo steps, formats, and finds out types, none of which may block typing.

It also guarded loops, with acorn, until December 2026. On the main thread, that and the packing took 65 ms for 100 KB of JS. The scanner in `loops.ts` is about four times faster than acorn, so it runs there, and nothing waits for the worker any more.

The loop guard is needed because sandboxed iframes can share our process: an endless loop in a dot, such as a half-typed `while`, froze the editor in testing.

## `<dot-sixteen>`: from 55 to 15 kB

What a dot on another page loads, gzipped, before and after December 2026:

| | Before | Now |
|:--|--:|--:|
| At the start | 16.2 kB, in two requests one after the other | **14.8 kB, in one** |
| Half a second later, without anyone touching it | 38.8 kB | **0** |
| When an editor gets the focus | 38.1 kB | **20.6 kB** |
| When the JS editor gets it | 63.3 kB | 74.1 kB, with the parser and the worker that it had before |
| **All of that** | **156.3 kB** | **109.5 kB**, and 21.4 kB for rare types |

A page with 15 dots, on 4G with the CPU slowed down 4x, median of 7:

| | Before | Now |
|:--|--:|--:|
| First result | 968 ms | **516 ms** |
| Main thread | 923 ms | **424 ms** |
| Memory | 8.5 MB | **3.4 MB** |

With a single dot, the first result comes after 337 ms instead of 397. In the app, typing in a 50 KB dot takes 67 ms per key instead of 77 (27 rounds of `bench/perf.mjs`), and its other times are the same.

- **The loop guard needs no parser.** `while (x)` becomes `while (__loop(),x)`, and a `for` gets its guard in front of the body, so nobody has to know where a body ends. What is left is to tell strings, comments and regular expressions from code. Compared with acorn on 2,554 files with 21,504 loops: none missed, none broken. The browser checks the result, and if it does not parse, the script runs as it was written.
- **The browser says whether code parses**, also where a page forbids `new Function`: as an event handler, which it parses when that is read, or as a module whose first import cannot work.
- **Our own Emmet**, with the abbreviations of the real one, which the tests compare it with. The price is about 400 lines to maintain.
- **The types of rare objects** are a file of their own. CSS properties and the constants of WebGL come from the browser.
- **Dots far from view do not run**, and `view="result"` has no editors.

Not kept:

| | |
|:--|:--|
| The highlighter in place of a parser | About four times slower, and far too slow in minified code |
| No loop guard | A sandboxed frame still froze the page |
| The editor as a file of its own | 8 kB for a dot that only shows its result, but one more round trip for all others |
| Nothing at all until a dot is near view | Its editors would be missing from the tab order |
| Types and names in columns, or in another order | Smaller with gzip, larger with Brotli |
| Shorter names for properties | 95 bytes |

## One HTML file

Inlining the entry JS and CSS saves a round trip: first paint at 282 ms instead of 340 (-17%), for the same bytes.

**The page shows before its script has arrived.** In the file come first the CSS, then the markup, and the script last, so the first 4.5 kB are enough for the first frame. A few lines in `index.html` give it the theme, the divider, and whether the dot is someone else's; `test/first-frame.test.mjs` checks that nothing moves after that.

| 48 rounds, 4G, CPU 4x slower | Script first | Script last | |
|:--|--:|--:|:--|
| First paint | 208 ms | **128 ms** | -38% (-40 to -37%) |
| Editors ready | 218 ms | 221 ms | noise |
| Result painted | 236 ms | 238 ms | noise |

The price: for about 90 ms, longer on a slow network, the page can be seen but does not react yet.

**What loads later imports from the entry** like from any file, although that has no address in the page: the build turns these imports into reads of a global, see `shareEntry()` in `vite.config.ts`. This needs two things of the code that the entry reaches: no `await` at the top level, with which the bundler splits it into several files, and no exported `let`, because the reads are copies.

Tried, and not kept:

- **The script as a file of its own**, for the browser's cache of compiled code: the result came 55 to 67% later on a fast CPU, and repeat visits were no faster.
- **The result before the editors**, for someone else's dot: 206 to 185 ms, but until the editors are there, nothing around the result works.

## Service worker: the page from the cache

`apps/dotsixteen/src/sw.ts` answers with the page it has kept, and looks for a new one after that. Opening the app again, on 4G with the CPU slowed down 4x, 16 rounds each:

| | First paint |
|:--|--:|
| From the server | 152 ms |
| From the service worker | **88 ms** |

Since the script comes last in the page, see above, a repeat visit paints after 60 ms instead of 130 (8 rounds, another day and machine than the table).

- **The first visit does not wait for it.** It is registered a second after the start, from the chunk with the dots, so it adds nothing to the startup. Then it fetches all files, about 200 kB, also those that not everyone needs.
- **A new version** only fetches the files that changed. It shows one visit later: the price for not asking the server first.
- **Files of the old version stay** until no page is open that may load them. Before, a page that was open during a deployment could no longer load what it had not loaded yet.
- **Not kept: letting the browser answer without starting the worker** (Static Routing API). The page arrives 7 ms sooner, but paints no sooner, and the worker would not learn when to delete old files.
- **To get rid of it**, deploy a `sw.js` that calls `registration.unregister()`. Without the file, browsers go on with the last one.

## What is left out of the startup

| | Saved |
|:--|--:|
| A UI framework, see [above](#ui-framework-none) | 9 kB, and before that 3.2 kB of it that the app never used |
| Highlighting with one pattern for each language, in place of an engine for TextMate grammars | 1.5 kB |
| Files, Markdown and themes load with the dots drawer, a second after the start | 0.7 kB |

Not done: telling the bundler that writing to properties has no side effects breaks the runner.

## Perceived speed

- The result loads in a hidden frame and swaps in once painted, so edits never flash white.
- HTML and CSS edits apply in place at once. Only a script needs a reload.
- An editor shows its text and colors in the same frame as the key press.
- The result stays where it was scrolled to when its script runs again.
- The dots and what follows on Copy link only move in, they do not fade in. What is there can be read at once.

From pressing the mouse until it can be read, with 80 ms until the button is released, CPU 4x slower:

| | Before | Now | |
|:--|--:|--:|:--|
| The dots, first time | 279 ms | **173 ms** | -40 to -32% |
| The dots, again | 262 ms | **147 ms** | -49 to -44% |
| Copy link | 252 ms | **160 ms** | -40 to -33% |

The first two are the fading alone. For Copy link it is also the QR code: it took most of the script, because it tried all eight patterns to find the best. Now it has a set one, and scans as well (157 of 160 links with either).

Tried, and not kept:

- **Building the dots on press, showing them on release:** noise.
- **Another dot by a real navigation or with a view transition**, in place of a reload: noise.

## From key press to result

One key press in a small dot until the result shows it (`bench/result/stages.mjs`), median of 9, CPU at full speed / slowed down 4x:

| | Before | Now |
|:--|--:|--:|
| CSS | 11 to 17 / 24 to 29 ms | 9 / 16 ms (same path, so the difference is noise) |
| HTML | 166 / 199 ms | **17 / 18 ms** |
| JS | 167 / 205 ms | **55 / 69 ms** |

Before, 75 to 90% of the time was our own 150 ms pause, and most of the rest was building a new iframe.
The pause was there because every reload runs the dot's script again and loses its state.

Other ways to get new HTML on screen, from sending it until painted (`bench/result/strategies.mjs`, a prototype outside the app, median of 7):

| | 5 rows, 1x | 5 rows, 4x | 500 rows, 1x | 500 rows, 4x |
|:--|--:|--:|--:|--:|
| New iframe (before) | 18 ms | 37 ms | 23 ms | 99 ms |
| Spare iframe, ready before the edit | 2.8 ms | 11 ms | 15 ms | 67 ms |
| `innerHTML` in place | 2.4 ms | 7.6 ms | 18 ms | 68 ms |
| Patch only what differs, in place | 2.5 ms | 6.7 ms | 6.4 ms | 30 ms |
| Change one text node, the floor | 2.3 ms | 5.3 ms | 2.7 ms | 10 ms |

What we built on this:

1. **HTML: patched into the running page at once.** We compare the old source with the new one, not with the page, so what a script changed elsewhere stays. If the page no longer matches, it reloads. The script runs again after the 150 ms pause, and dots without one never reload.
2. **JS: written into a spare iframe** that was prepared before. The pause adapts to how long the last run took: 50 to 150 ms.
3. **Half-typed code waits.** JS that does not parse keeps the last good result for 500 ms more, and code that calls `alert` or `fetch` keeps the full pause. HTML with an unfinished tag is not patched.

The spare iframe is made after the first key press has painted. Within it, it made that key the slowest: without, the typing latency (p95) is 24 to 32% lower.

`test/patch.test.mjs` makes random edits and checks that patching gives the same page as a reload.

Tried in December 2026, and not kept:

- **No pause for JS that ran in under 50 ms:** a single edit shows after 56 ms instead of 91, but while typing the time jumps between fast and slow.
- **HTML and CSS without waiting for the next frame:** the result is no sooner, and the frame of the key takes 32 ms instead of 17.
- **The page before the worker has guarded its loops:** 343 to 268 ms on the first visit, but CSS animations start twice.

In this Chromium the sandboxed iframe shares our process, so a slow dot also slows typing down.
