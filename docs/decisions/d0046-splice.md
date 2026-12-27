# d0046 perf(editor): the browser types short edits

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** b877af9, b910768, 0519511, 04111e4
- **Research:** [r0017](../research/r0017-inp.md)

## Context

In a 50 KB dot, Enter took 184 ms until it showed.

## Decision

Short edits go in with `execCommand`, and the result is compared with what it should be. `npm run inp` measures interactions the way INP does.

## Alternatives

- `setRangeText()`: Chrome lays out all of the text again.

## Consequences

- INP of a session went from 184 to 80 ms.
- Not measured in Safari and Firefox.
