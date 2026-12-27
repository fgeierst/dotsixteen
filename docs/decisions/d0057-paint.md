# d0057 perf(app): the page shows before its script, and nothing fades in

- **Status:** Accepted
- **Date:** 2026-12-27
- **Commits:** 8316dde, 65a0853, 3813738, 0ef6a38
- **Research:** [r0014](../research/r0014-startup.md), [r0017](../research/r0017-inp.md), [r0025](../research/r0025-ideas.md)

## Context

The first paint waited for a script that it does not need. And the dots were there in time, but still invisible.

## Decision

`index.html` has the CSS first, then the markup, and the script last. The dots and what follows on Copy link only slide. The QR code has a set pattern. What loads later imports from the entry, and the build turns that into reads of a global.

## Alternatives

- The script as a file of its own: the result 55 to 67% later.
- The result before the editors: nothing around it would work yet.

## Consequences

- First paint after 128 ms instead of 208.
- For about 90 ms the page can be seen but does not react.
- Code that the entry reaches must not `await` at the top level, nor export a `let`.
