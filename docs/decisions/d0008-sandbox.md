# d0008 feat(preview): dots run in a sandboxed iframe with a loop guard

- **Status:** Accepted
- **Date:** 2026-12-22
- **Commits:** df3ea35
- **Research:** [r0003](../research/r0003-codec.md), [r0022](../research/r0022-fragments.md)

## Context

Anyone can send a link with code. And a half-typed `while` froze the editor, because a sandboxed iframe can share its process.

## Decision

An iframe with an opaque origin, without `allow-same-origin`. A new result loads hidden and is swapped in once painted. The JS gets a guard that stops loops after one second without a pause.

## Alternatives

- `allow-same-origin`: every dot could read and change the app.
- No guard: the editor freezes.

## Consequences

- `localStorage` and the like throw in dots, see [known issues](../KNOWN-ISSUES.md).
- Scripts written into the HTML are not guarded.
