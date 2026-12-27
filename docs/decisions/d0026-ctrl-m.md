# d0026 feat(a11y): Ctrl M lets Tab leave the editors

- **Status:** Accepted, not merged: branch `claude/friendly-planck-xfljb0`
- **Date:** 2026-12-24
- **Commits:** 48b3de9, 5710035
- **Research:** [r0009](../research/r0009-a11y.md)

## Context

Escape and then Tab has to be done again for every editor. Suggestions open unasked, and there was no way to ask where one is.

## Decision

Ctrl M switches what Tab does, until it is pressed again. Ctrl Space asks for suggestions. The search gets “Where am I?”, `:12` for a line, and help with the keys.

## Alternatives

- A mode for screen readers: a page cannot detect one.
- Tab leaving by default: people expect it to indent.

## Consequences

- Built before the redesign ([d0024](d0024-line.md)), so it needs work before it can be merged.
