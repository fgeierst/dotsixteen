# r0023 build(worker): parsers for JS, smaller than acorn

- **Status:** Done: none is
- **Date:** 2026-12-26
- **Decisions:** [d0059](../decisions/d0059-loops.md)

acorn is most of the worker. Is there something smaller? Each bundled alone, minified and gzipped, with 11 samples of current syntax:

| | Size | Samples it reads |
|:--|--:|:--|
| **acorn** | **34.1 kB** | **all** |
| meriyah | 34.4 kB | all |
| esprima | 30.0 kB | none |
| seafox | 27.5 kB | none |
| cherow | 23.7 kB | 4 |
| es-module-lexer | 19.2 kB | only finds imports and exports |
| @lezer/javascript | 46.6 kB | not noted |
| @babel/parser | 76.1 kB | not noted |

Taking acorn's tables of Unicode and its check of regular expressions from the browser saves 12 kB, but that is a fork.
To only guard loops, a small scanner is enough: on 13,041 files with 47,247 loops it missed and broke none. See [d0059](../decisions/d0059-loops.md).
