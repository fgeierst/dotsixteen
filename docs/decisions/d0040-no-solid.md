# d0040 refactor(ui): no UI framework

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** de04bfb
- **Research:** [r0004](../research/r0004-framework.md), [r0014](../research/r0014-startup.md)

## Context

Solid was 9 kB of a start of 31, for a page where only a few texts and attributes change.

## Decision

The markup is in `index.html`, and `app.ts` connects it.

## Alternatives

- Keep Solid: worth it with lists or parts that come and go.

## Consequences

- First paint 11% sooner.
- Whoever changes a value has to call what shows it, such as `showTitle()`.
