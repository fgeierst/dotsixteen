# r0004 perf(ui): no framework, Solid and Svelte compared

- **Status:** Done, the row without one added on 2026-12-25
- **Date:** 2026-12-23
- **Decisions:** [d0011](../decisions/d0011-solid.md), [d0040](../decisions/d0040-no-solid.md)

Unless it says otherwise: Chromium 159, CPU slowed down 4x, 4G (60 ms, 9 Mbit/s) where loading is involved, medians. The numbers compare options on one machine, and lower is better.

Since the end of December 2026 the page around the editors and the result is plain: its markup is in `index.html`, and `app.ts` connects it.
After the start only a few texts and attributes in it change. The editors, the dots drawer and all else never used a framework.

33 rounds of startup, against the last version with Solid and before [what is left out](r0014-startup.md#what-is-left-out-of-the-startup). Of the 13.9 kB, 9 are Solid itself.

| | With Solid | Without | |
|:--|--:|--:|:--|
| Startup bytes (gz) | 36.4 kB | 22.4 kB | -38% |
| First paint | 284 ms | 252 ms | -11% (-14 to -9%) |
| Editors ready | 293 ms | 262 ms | -11% (-13 to -8%) |
| Startup main thread | 249 ms | 223 ms | -10% (-14 to -8%) |

The price: whoever changes a value has to call what shows it, such as `showTitle()`. A framework is worth another look if this page gets lists or parts that come and go.

## Before that: Solid or Svelte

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
