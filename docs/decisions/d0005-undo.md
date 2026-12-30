# d0005 feat(editor): our own undo, one history for the whole dot

- **Status:** Accepted
- **Date:** 2026-12-22
- **Commits:** df3ea35, 79ceed6
- **Research:** [r0001](../research/r0001-editors.md)

## Context

Chrome splits its undo into single characters when the page changes while typing, and takes 3.5 s for a scripted edit of 2,000 lines.

## Decision

One stack for each dot, across its editors, kept with the recent dots. Ctrl/⌘ Z undoes the last change wherever it was, and goes there.

## Alternatives

- The browser's undo: see above.

## Consequences

- The title is not part of it.
- It made the time knob ([d0021](d0021-line.md)) and the replay ([d0025](d0025-replay.md)) possible.
