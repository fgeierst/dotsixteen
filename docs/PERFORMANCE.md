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
| Regressions "shouldn't be accepted without good reason" | CI fails if a critical metric is 5% worse (important: 10%) and clear of the noise |
| `warn_if_gt` around slow code | A console warning for any real interaction over 100 ms (`src/core/perf.ts`) |

CI also checks absolute budgets. Comparing a build with itself reports "noise" on every row, as it should.

## Solid or Svelte: Solid, narrowly

Same DOM, same core, 70 rounds of startup and 8 of editing.

| | Solid 2.0 | Svelte 5.63 | |
|:--|--:|--:|:--|
| Startup bytes (gz) | 23.3 kB | 27.1 kB | Svelte +16% |
| First paint | 250 ms | 264 ms | Svelte +6% (3 to 14%) |
| Editors ready | 263 ms | 273 ms | Svelte +4% (3 to 5%) |
| Startup main thread | 216 ms | 226 ms | Svelte +5% (3 to 6%) |
| Typing, per key | 21.4 ms | 21.7 ms | noise |
| CSS edit to result | 26 ms | 25 ms | noise |
| JS edit to result | 194 ms | 195 ms | noise (150 ms is a deliberate pause) |

Measured before resizable panes and completion were added (Solid's page is now 26 kB); `npm run perf:ui` gives current numbers.
Typing is a tie because the editor, not the framework, does that work. For an app of this size the choice is not a performance decision.

## Editor: our own, on MicroLighter's tokenizer

Three editors on a page (`cd bench/editors && npm install && npm run bench`). Main-thread time per key press, by document size:

| | Transfer (gz) | Ready | 1 KB | 10 KB | 50 KB |
|:--|--:|--:|--:|--:|--:|
| `<textarea>`, the floor | 1.7 kB | 234 ms | 10 ms | 19 ms | 38 ms |
| **`src/editor`** | **8.8 kB** | **290 ms** | **17 ms** | **20 ms** | **31 ms** |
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

- **Highlighting resumes at the changed line** and stops where the result is the same as before. In the app with a 50 KB dot this took typing from 76 to 56 ms per key.

The table predates that last change and completion.

### Completion and Emmet

About 28 kB (gz), mostly Emmet, in a chunk that loads when an editor is first focused, so startup pays under 1 kB.
Names come from the browser itself (`CSS.supports`, the prototypes of DOM classes) and from the words in the dot, not from bundled lists; only HTML tags and attributes are listed.

| | With | Without | |
|:--|--:|--:|:--|
| Typing, per key | 26.9 ms | 25.8 ms | noise |
| Typing latency, p95 | 32.8 ms | 28.6 ms | slower by 0.5 to 20% |
| Typing, 50 KB dot | 63.4 ms | 63.9 ms | noise |

The price of our own editor is about 780 lines, 240 of them completion, that we maintain. If we ever need multiple cursors, folding or search within the editor, CodeMirror 6 is the one to switch to; `createEditor()` is the only place to change.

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

It packs the link and parses the JS to guard loops. The parser is bigger than the whole app, and loads after startup.

| | Main thread blocked, without worker | With worker |
|:--|--:|--:|
| 2 KB of JS | 7.5 ms | 1.2 ms |
| 20 KB | 18.3 ms | 1.2 ms |
| 100 KB | 65.2 ms | 3.0 ms |

The loop guard is needed because sandboxed iframes can share our process: an endless loop in a dot, such as a half-typed `while`, froze the editor in testing.

## One HTML file

Inlining the entry JS and CSS saves a round trip: first paint at 282 ms instead of 340 (-17%), for the same bytes.

## Perceived speed

- The result loads in a hidden frame and swaps in once painted, so edits never flash white.
- CSS edits apply in place, without a reload, and keep the dot's state.
- A pane shows its text and colors in the same frame as the key press.

## From key press to result

One key press in a small dot (`bench/result/stages.mjs`), median of 9, CPU at full speed / slowed down 4x:

| | Key to input | Waiting for a pause | New iframe until painted | Total |
|:--|--:|--:|--:|--:|
| CSS | 1 / 4 ms | none | none, applied in place | **11 to 17 / 24 to 29 ms** |
| HTML | 1 / 3 ms | 152 / 153 ms | 14 / 43 ms | **166 / 199 ms** |
| JS | 1 / 4 ms | 151 / 153 ms | 15 / 49 ms | **167 / 205 ms** |

So the bottleneck is our own 150 ms pause (75 to 90%), then building a new iframe. The editor itself is not.
The pause is there because every reload runs the dot's script again and loses its state.

Other ways to get new HTML on screen, from sending it until painted (`bench/result/strategies.mjs`, a prototype outside the app, median of 7):

| | 5 rows, 1x | 5 rows, 4x | 500 rows, 1x | 500 rows, 4x |
|:--|--:|--:|--:|--:|
| New iframe (today) | 18 ms | 37 ms | 23 ms | 99 ms |
| Spare iframe, ready before the edit | 2.8 ms | 11 ms | 15 ms | 67 ms |
| `innerHTML` in place | 2.4 ms | 7.6 ms | 18 ms | 68 ms |
| Patch only what differs, in place | 2.5 ms | 6.7 ms | 6.4 ms | 30 ms |
| Change one text node, the floor | 2.3 ms | 5.3 ms | 2.7 ms | 10 ms |

What follows from this, not built yet:

1. **HTML: patch the running page at once**, without the pause, and run the script again only after one. Elements that are new have no listeners until then.
2. **JS: keep a spare iframe ready**, and shorten the pause when the dot's last run was quick. Some pause has to stay: half-typed code should not run.
3. **CSS** is near the floor. It waits for a frame before sending; sending at once could save part of one.

In this Chromium the sandboxed iframe shares our process, so a slow dot also slows typing down.
