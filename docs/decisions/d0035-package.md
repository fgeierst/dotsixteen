# d0035 refactor(build): packages/dot for other pages, apps/dotsixteen for the app

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** c8aaf16, 38233cc, 06ded19

## Context

Dots should work in other pages, such as an LMS or a learning app.

## Decision

The package runs and edits dots, and knows nothing about links, saving or the app. It has an element, `<dot-sixteen>`, and there is a page for an `<iframe>`. The license is MIT.

## Alternatives

- The element alone: a page's content security policy also applies to dots in it, and blocks them.

## Consequences

- `el.check()` is for feedback, not for grades: a dot can fake the answer.
- Not tried in a real LMS.
