# d0018 test(a11y): every view and every keyboard flow

- **Status:** Accepted
- **Date:** 2026-12-23
- **Commits:** b51b563

## Context

Keyboard users must always know where they are, and it has to work by voice, zoomed in and in high contrast.

## Decision

Every test of the app ends with a check by axe. `test/a11y.test.mjs` opens each view in seven modes and walks through the flows: after each key the focus must be visible, marked and named. Commands stand in for dragging.

## Alternatives

- None recorded.

## Consequences

- It checks what assistive technology is given. **It has not been tried with real screen readers yet.**
