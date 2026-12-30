# d0011 perf(preview): patch HTML and CSS in place, and run JS in a spare iframe

- **Status:** Accepted
- **Date:** 2026-12-23
- **Commits:** 422f92c
- **Research:** [r0005](../research/r0005-result.md)

## Context

75 to 90% of the wait for the result was our own pause of 150 ms.

## Decision

HTML and CSS edits are patched into the running page at once, and its script runs again after the pause. JS runs in an iframe that was prepared before.

## Alternatives

- `innerHTML` in place: twice as slow in large pages.
- No pause for JS: half-typed code would run.

## Consequences

- HTML shows after 17 ms instead of 166, JS after 55 instead of 167.
- New elements only react after the script has run again, which resets the state of the dot.
