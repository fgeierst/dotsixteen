# d0032 feat(preview): JS that imports or awaits runs as a module

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** 0800ed0
- **Research:** [r0011](../research/r0011-pens.md)

## Context

11 of 106 pens failed because of `import` or `await` at the top level.

## Decision

Such JS becomes `type="module"`, all other stays a classic script. Dots may also write to the clipboard.

## Alternatives

- None recorded.

## Consequences

- In a module, `onclick="…"` in the HTML cannot call its functions.
