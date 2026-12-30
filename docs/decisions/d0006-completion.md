# d0006 feat(editor): suggestions and Emmet on Tab, loaded on first focus

- **Status:** Accepted
- **Date:** 2026-12-22
- **Commits:** 1af6580
- **Research:** [r0001](../research/r0001-editors.md)

## Context

Writing HTML and CSS without completion is slow, but Emmet alone is larger than the whole app.

## Decision

Tab accepts a suggestion, expands an abbreviation, or indents. All of it loads when an editor is first focused.

## Alternatives

- Loading it at the start: too many bytes.

## Consequences

- Tab no longer leaves the editor. Escape and then Tab does, and screen readers are told so. See also [r0009](../research/r0009-a11y.md).
