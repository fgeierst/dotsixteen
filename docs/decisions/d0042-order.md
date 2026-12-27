# d0042 fix(a11y): the line of controls comes where it is seen

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** e40d71f

## Context

In wide windows Tab reached the controls at the top only after the whole result.

## Decision

`layout.ts` moves the line in the DOM with `moveBefore()` when the layout changes.

## Alternatives

- Another order by CSS alone: the cause of the problem.

## Consequences

- About 60 bytes at the start.
