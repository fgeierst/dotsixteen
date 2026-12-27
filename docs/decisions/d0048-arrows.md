# d0048 feat(editor): the arrow keys go through all languages

- **Status:** Accepted
- **Date:** 2026-12-26
- **Commits:** de6037a

## Context

The code looks like one text, but the cursor stopped at the end of each language.

## Decision

↓ in the last line leads to the next language, and from the very bottom to the top. ↑ does the reverse. Folded languages are left out.

## Alternatives

- ↓ only: would feel broken.

## Consequences

- It loads with the suggestions, so it is missing in the first second.
