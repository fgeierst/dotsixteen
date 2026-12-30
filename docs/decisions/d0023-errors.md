# d0023 feat(errors): the first error of a dot, in the heading of its language

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** bfae5dd

## Context

The app said nothing when a script failed.

## Decision

The heading shows the first error, 500 ms after the last key, and the number of its line is marked. Errors come from the browser.

## Alternatives

- The display: 1 of 19 messages fit on a laptop.
- The end of the line: only short hints fit.
- A strip below the code: takes 1 or 2 of 8 lines on a phone.
- On the result: covers the page.
- TypeScript as a checker: no. In our trial, the browser and a few checks of our own found as many mistakes (18 of 24).

## Consequences

- 14 of 19 messages fit, the others need a click.
- Those few checks of our own are not built.
