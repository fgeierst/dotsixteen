# d0056 feat(ui): a dot from a link opens with its code

- **Status:** Accepted
- **Date:** 2027-01-01

## Context

A dot from someone else opened on its result alone, and its code was behind “View source” ([d0035](d0035-visitors.md)). One's own dots opened with the code. dotsixteen is a tool for coding first.

## Decision

Every dot opens the same way: the code and the result, with the cursor in the code, but not on a touch screen. Nobody has to be told first whose dot it is.

Whoever hides the code of someone else's dot still sees the logo beside “View source”, so that a dot cannot pose as a site of its own.

## Consequences

- `index.html` no longer guesses whose dot it is, so the first frame cannot be wrong about it.
- On a phone a visitor sees the result in the upper part only, until they hide the code.
