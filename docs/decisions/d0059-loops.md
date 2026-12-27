# d0059 build(worker): our own loop guard, and acorn as it is

- **Status:** Accepted, not merged: branch `claude/charming-mendel-ntt00x`
- **Date:** 2026-12-27
- **Commits:** 1f919b4, ba050df, ce48747
- **Research:** [r0023](../research/r0023-parsers.md)

## Context

acorn is 36 of the 39 kB that every dot loads, mostly to stop endless loops.

## Decision

A small scanner of our own guards loops. acorn stays the package from npm, and loads only for types.

## Alternatives

- A slimmer acorn: built, and taken back, because we would maintain a fork.
- No guard: a sandboxed dot still froze the page.

## Consequences

- Rare code confuses the scanner, such as a method named `while`. The guard is against accidents, not attacks.
