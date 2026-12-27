# d0038 test(app): cheaper tests with the same checks

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** b502bcd
- **Research:** [r0016](../research/r0016-test-time.md)

## Context

`npm test` had become slow.

## Decision

axe opens each view once and switches the colors there, random cases run in groups, and Chromium starts without the optimizer of V8.

## Alternatives

- Vitest in the browser: the time is spent in Chromium either way, and it does not suit tests with reloads and several tabs.
- More tests at once: the processor is already busy.

## Consequences

- 85 s instead of 107, not the big step we wanted.
- Planted bugs are found as before.
