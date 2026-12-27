# r0028 perf(embed): `<dot-sixteen>` from 55 to 15 kB

- **Status:** Done
- **Date:** 2026-12-27
- **Decisions:** [d0059](../decisions/d0059-loops.md), [d0060](../decisions/d0060-embed.md)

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
