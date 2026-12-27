# d0011 build(ui): Solid, after writing the UI in Solid and Svelte

- **Status:** Superseded by [d0040](d0040-no-solid.md)
- **Date:** 2026-12-23
- **Commits:** df3ea35, df32441
- **Research:** [r0004](../research/r0004-framework.md)

## Context

We wrote the UI twice, to measure which framework is faster.

## Decision

Keep Solid, drop Svelte.

## Alternatives

- Svelte: 17% more startup bytes, and otherwise within the noise.
- Keeping both: every change to the UI twice.

## Consequences

- One build and one run of the tests.
