# d0016 test(fuzz): random cases against rules that always hold

- **Status:** Accepted
- **Date:** 2026-12-23
- **Commits:** c276947, 755701c

## Context

Undo, saving, the recent dots and the loop guard can lose or damage someone's work.

## Decision

Property-based tests with fast-check, with a fixed seed in `npm test`, and longer by hand. Saving runs in a simulated browser, in any order of events.

## Alternatives

- Coverage-guided fuzzing: what parses untrusted input is mostly the browser.
- A nightly run: not taken up.

## Consequences

- It found 9 bugs at once. Turn a real one into an ordinary test.
