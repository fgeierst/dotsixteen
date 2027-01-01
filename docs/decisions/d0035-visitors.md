# d0035 feat(ui): an arrow hides the code, View source brings it back

- **Status:** Accepted, but a link opens with its code since [d0056](d0056-editor-first.md)
- **Date:** 2026-12-26
- **Commits:** c74c483, 8a6da74, c3c99b9

## Context

The dots on the divider did not say that a click hides the code. And whoever opened a link saw a strip full of controls.

## Decision

A triangle on the divider points to where the code goes. The result alone has only “View source” at its bottom, and for visitors the logo, and “Replay” if it is shared.

## Alternatives

- Only pulling the divider (2465f00): too hidden.
- A floating “Show code” (4473df6): replaced.
- Three or five dots: look like a handle.
- A key in the line: takes 56 px from the title.

## Consequences

- A click on the triangle hides, a drag beside it resizes: two targets close together.
