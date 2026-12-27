# r0014 perf(app): where the bytes and the time of the start go

- **Status:** Done
- **Date:** 2026-12-25
- **Decisions:** [d0007](../decisions/d0007-inline.md), [d0040](../decisions/d0040-no-solid.md), [d0047](../decisions/d0047-offline.md), [d0057](../decisions/d0057-paint.md)

Unless it says otherwise: Chromium 159, CPU slowed down 4x, 4G (60 ms, 9 Mbit/s) where loading is involved, medians. The numbers compare options on one machine, and lower is better.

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

## What is left out of the startup

| | Saved |
|:--|--:|
| A UI framework, see [r0004](r0004-framework.md) | 9 kB, and before that 3.2 kB of it that the app never used |
| Highlighting with one pattern for each language, in place of an engine for TextMate grammars | 1.5 kB |
| Files, Markdown and themes load with the dots drawer, a second after the start | 0.7 kB |

Not done: telling the bundler that writing to properties has no side effects breaks the runner.

Also not worth it: commenting by Ctrl / with the suggestions saves 172 bytes, but the key would wait for them. Smaller splits save 93 to 519 bytes each.

## A page from the service worker

`apps/dotsixteen/src/sw.ts` answers with the page it has kept, and looks for a new one after that. Opening the app again, on 4G with the CPU slowed down 4x, 16 rounds each:

| | First paint |
|:--|--:|
| From the server | 152 ms |
| From the service worker | **88 ms** |

Since the script comes last in the page, see above, a repeat visit paints after 60 ms instead of 130 (8 rounds, another day and machine than the table).

- **Letting the browser answer without starting the worker** (Static Routing API): the page arrives 7 ms sooner, but paints no sooner.

How it behaves, and how to get rid of it: [d0047](../decisions/d0047-offline.md).
