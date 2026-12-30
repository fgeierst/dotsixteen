# d0026 feat(editor): format code with js-beautify, on Ctrl/⌘ S

- **Status:** Accepted, on Ctrl/⌘ S since 2026-12-26
- **Date:** 2026-12-25
- **Commits:** 1472eea, 2cc734c
- **Research:** [r0012](../research/r0012-formatters.md)

## Context

Code gets untidy, most of all while trying things.

## Decision

One command for HTML, CSS and JS, as one step to undo. Dots save themselves, so the key for saving is free. If anything but whitespace would change, the code is left alone.

## Alternatives

- Prettier: 225 kB instead of 24, and refuses half-typed code.
- oxfmt in WebAssembly: 1,418 kB, refuses it too.
- Shift Alt F: the key before.

## Consequences

- Quotes, semicolons and long lines stay as they are.
- In the first second the browser's own dialog for saving still opens.
