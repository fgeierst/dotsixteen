# r0001 perf(editor): code editors compared

- **Status:** Done
- **Date:** 2026-12-22
- **Decisions:** [d0004](../decisions/d0004-own-editor.md), [d0005](../decisions/d0005-undo.md), [d0006](../decisions/d0006-completion.md)

Unless it says otherwise: Chromium 159, CPU slowed down 4x, 4G (60 ms, 9 Mbit/s) where loading is involved, medians. The numbers compare options on one machine, and lower is better.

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

The table predates that last change and completion. The patterns that say what gets which color began as MicroLighter's TextMate grammars. Since 0.30.0 each language is one regular expression (`languages.ts`), which is smaller and takes less time per key.

## Completion and Emmet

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
