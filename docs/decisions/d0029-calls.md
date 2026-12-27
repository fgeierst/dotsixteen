# d0029 feat(editor): complete whole calls, with Tab from gap to gap

- **Status:** Accepted, not built
- **Date:** 2026-12-25

## Context

Completing `querySelector` still leaves the brackets, quotes and arguments to type.

## Decision

A suggestion fills in the call. Tab goes to its next gap, and Enter, Escape or a click ends that.

## Alternatives

- Arrow keys or the mouse only.

## Consequences

- Tab does not indent until the last gap.
- About 55 names would cover 89% of the calls in 64 sample programs, in under 0.5 kB.
