# d0019 feat(a11y): only say what a screen reader would miss

- **Status:** Accepted
- **Date:** 2026-12-23
- **Commits:** b51b563, 1b4cab9

## Context

Some messages came after every pause in typing, and some changes came without a word.

## Decision

Announce results away from the focus, text changed by a key, keys that did nothing, and problems once. Stay silent about indenting, saving and updates of the result.

## Alternatives

- Announcing indents too: taken out after trying it.

## Consequences

- The table is in [docs/ACCESSIBILITY.md](../ACCESSIBILITY.md).
