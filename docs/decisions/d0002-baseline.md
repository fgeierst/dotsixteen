# d0002 build(browsers): Baseline Newly available, without fallbacks

- **Status:** Accepted, confirmed on 2026-12-24
- **Date:** 2026-12-22
- **Commits:** df3ea35, 735af02

## Context

New platform features can replace libraries and our own code.

## Decision

Use what the current versions of all major browsers have, without fallbacks.

## Alternatives

- The new feature, with the old JavaScript as a fallback: more code for every feature.

## Consequences

- Older browsers are left out, such as Safari before 27.3. Only `ariaNotify` has a fallback, because Safari lacks it.
- Tests run in Chromium only.
