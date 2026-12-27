# r0012 feat(editor): code formatters compared

- **Status:** Done for the app, open for our own code
- **Date:** 2026-12-25
- **Decisions:** [d0034](../decisions/d0034-format.md)

## In the app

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

## For our own code

Not decided. oxfmt 0.84.0 formats our 127 files in 0.1 s, Prettier in 2.2, with the same result at a width of 140. The build stays the same.

| Width | Lines added | Removed |
|:--|--:|--:|
| 80 | 12,730 | 3,989 |
| 100 | 8,972 | 2,833 |
| 140 | 5,998 | 2,088 |
| 320 | 4,435 | 1,927 |

If we do it: 140, without Markdown and HTML, and with the commit in `.git-blame-ignore-revs`.
