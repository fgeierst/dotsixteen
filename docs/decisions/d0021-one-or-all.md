# d0021 feat(editor): show one language or all, never two

- **Status:** Accepted, folds by the name only since 2026-12-26
- **Date:** 2026-12-24
- **Commits:** 6bc9f13, 9cd0d0f, 263f452

## Context

One wants room for the language one works on.

## Decision

A click on the name of a language folds the others away, a second one brings them back.

## Alternatives

- Any two languages: built, and taken out again.
- The whole heading as the target: replaced by its name, reason not recorded.

## Consequences

- On touch screens the names are at least 48 px high, but “js” is only 37 px wide.
