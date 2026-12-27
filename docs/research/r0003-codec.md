# r0003 perf(link): native compression, WebAssembly, and a worker

- **Status:** Done
- **Date:** 2026-12-22
- **Decisions:** [d0003](../decisions/d0003-link.md), [d0007](../decisions/d0007-inline.md), [d0008](../decisions/d0008-sandbox.md)

Unless it says otherwise: Chromium 159, CPU slowed down 4x, 4G (60 ms, 9 Mbit/s) where loading is involved, medians. The numbers compare options on one machine, and lower is better.

## WebAssembly

Candidates were the dot's link compression (`bench/codec`). Brotli makes links 6 to 15% shorter, but has to load before a dot can open.

| | Download (gz) | Load | Link, 20 KB dot | Encode | Decode |
|:--|--:|--:|--:|--:|--:|
| **Native `CompressionStream`** | **0** | **1 ms** | **9.1 kB** | **4.7 ms** | **2.6 ms** |
| fflate (JS) | 4.3 kB | 84 ms | 9.4 kB | 3.9 ms | 1.6 ms |
| lz-string (JS) | 1.6 kB | 72 ms | 13.3 kB | 10.8 ms | 3.3 ms |
| Brotli (WASM), quality 5 | 563 kB | 685 ms | 8.8 kB | 14.8 ms | 1.4 ms |
| Brotli (WASM), quality 11 | 563 kB | 689 ms | 7.8 kB | 192 ms | 1.4 ms |

## Web worker

It packs the link and the undo steps, formats, and finds out types, none of which may block typing.

It also guarded loops, with acorn, until December 2026. On the main thread, that and the packing took 65 ms for 100 KB of JS. The scanner in `loops.ts` is about four times faster than acorn, so it runs there, and nothing waits for the worker any more.

Before that:

| | Main thread blocked, without worker | With worker |
|:--|--:|--:|
| 2 KB of JS | 7.5 ms | 1.2 ms |
| 20 KB | 18.3 ms | 1.2 ms |
| 100 KB | 65.2 ms | 3.0 ms |

The loop guard is needed because sandboxed iframes can share our process: an endless loop in a dot, such as a half-typed `while`, froze the editor in testing.
