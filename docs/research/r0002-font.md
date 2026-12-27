# r0002 perf(ui): what a font of our own costs

- **Status:** Done: not used
- **Date:** 2026-12-22

Unless it says otherwise: Chromium 159, CPU slowed down 4x, 4G (60 ms, 9 Mbit/s) where loading is involved, medians. The numbers compare options on one machine, and lower is better.

Would Excalifont, the font of Excalidraw, slow down the start?

| | No font | A file of its own | Inlined |
|:--|--:|--:|--:|
| Transfer (gz) | 28 kB | 52 kB | 75 kB |
| First paint | 284 ms | 324 ms | 316 ms |
| Editors ready | 294 ms | 318 ms | 341 ms |
| Result painted | 329 ms | 322 ms | 394 ms |

Only for the title and the headings, it would still be most of the download. So we use the fonts of the system.
