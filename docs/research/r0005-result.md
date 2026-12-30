# r0005 perf(preview): from key press to result

- **Status:** Done
- **Date:** 2026-12-23
- **Decisions:** [d0011](../decisions/d0011-patching.md)

Unless it says otherwise: Chromium 159, CPU slowed down 4x, 4G (60 ms, 9 Mbit/s) where loading is involved, medians. The numbers compare options on one machine, and lower is better.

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
